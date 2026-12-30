import { Prisma } from '@prisma/client';
import {
  activeFilter,
  asDateFilter,
  filterDay,
  filterSpan,
  isActiveGroup,
  parseFilterParam,
  type ActiveCondition,
  type ActiveGroup,
  type FieldSummary,
} from '@airtable/contract';

// Lesson 47a/47b: filtering in Postgres (the browser never has all 100k rows). The active tree becomes ONE WHERE:
// each group is a pair of brackets joined by its own AND / OR. Field ids and values are PARAMETERS ($1, $2...),
// never SQL text.
export type FilterSql = { where: Prisma.Sql | null } | { error: string };

export function filterWhereSql(param: string | undefined, fields: FieldSummary[]): FilterSql {
  if (!param) return { where: null };
  const parsed = parseFilterParam(param);
  if (!parsed) return { error: 'That filter is not valid' };
  const active = activeFilter(parsed, fields);
  if (active.items.length === 0) return { where: null };
  const today = parsed.today ?? new Date().toISOString().slice(0, 10); // no day sent: the server's UTC day
  return { where: groupSql(active, today) };
}

// (a) AND (b) AND (c OR d): recursion, like the tree. Python comparison: " AND ".join(f"({part})" for part in parts)
function groupSql(group: ActiveGroup, today: string): Prisma.Sql {
  const parts = group.items.map(
    (item) => Prisma.sql`(${isActiveGroup(item) ? groupSql(item, today) : conditionSql(item, today)})`,
  );
  return Prisma.join(parts, group.conjunction === 'or' ? ' OR ' : ' AND ');
}

// The comparison operators (written into the SQL from this fixed list, never from the request)
const COMPARE: Partial<Record<ActiveCondition['operator'], string>> = {
  eq: '=', lt: '<', gt: '>', lte: '<=', gte: '>=',
  is: '=', isBefore: '<', isAfter: '>', isOnOrBefore: '<=', isOnOrAfter: '>=',
};

function compare(left: Prisma.Sql, operator: ActiveCondition['operator'], right: Prisma.Sql): Prisma.Sql {
  // "≠" / "is not": an empty cell counts as different (= instead would leave empty rows out: NULL <> x is NULL)
  if (operator === 'neq' || operator === 'isNot') return Prisma.sql`${left} IS DISTINCT FROM ${right}`;
  return Prisma.sql`${left} ${Prisma.raw(COMPARE[operator] ?? '=')} ${right}`;
}

function conditionSql({ field, operator, value }: ActiveCondition, today: string): Prisma.Sql {
  const key = Prisma.sql`${field.id}::text`; // the jsonb key, as a parameter
  const text = Prisma.sql`coalesce(cells ->> ${key}, '')`; // the cell as text, '' when empty

  // Empty: no key, '' or [] (an emptied multiple select / attachment list). A created time is never empty.
  if (operator === 'isEmpty' || operator === 'isNotEmpty') {
    const empty = field.type === 'createdTime' ? Prisma.sql`false` : Prisma.sql`${text} IN ('', '[]')`;
    return operator === 'isEmpty' ? empty : Prisma.sql`NOT (${empty})`;
  }

  switch (field.type) {
    case 'number': {
      // only real jsonb numbers become numeric (anything else = NULL, never a cast error)
      const num = Prisma.sql`(CASE WHEN jsonb_typeof(cells -> ${key}) = 'number' THEN (cells ->> ${key})::numeric END)`;
      return compare(num, operator, Prisma.sql`${value as number}::numeric`);
    }
    case 'checkbox':
      // ticked = true is stored, unticked = no key
      return value === true ? Prisma.sql`(cells ->> ${key}) = 'true'` : Prisma.sql`${text} <> 'true'`;
    case 'singleSelect':
    case 'multipleSelects':
    case 'singleCollaborator': {
      // One id (a string) or several (an array): both become a jsonb array, then compare it with the wanted ids
      const list = Prisma.sql`(CASE jsonb_typeof(cells -> ${key})
        WHEN 'array' THEN cells -> ${key}
        WHEN 'string' THEN jsonb_build_array(cells -> ${key})
        ELSE '[]'::jsonb END)`;
      const wanted = JSON.stringify(Array.isArray(value) ? value : [value]);
      // Python comparison: bool(set(cell_ids) & set(wanted))
      const shares = Prisma.sql`EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(${list}) AS a(v)
        JOIN jsonb_array_elements_text(${wanted}::jsonb) AS b(v) USING (v))`;
      switch (operator) {
        case 'hasAllOf': // @> = "contains every element of": set(wanted) <= set(cell_ids)
          return Prisma.sql`${list} @> ${wanted}::jsonb`;
        case 'isExactly': // contains each other = the same set
          return Prisma.sql`(${list} @> ${wanted}::jsonb AND ${wanted}::jsonb @> ${list})`;
        case 'is':
        case 'isAnyOf':
        case 'hasAnyOf':
          return shares;
        default: // isNot, isNoneOf, hasNoneOf
          return Prisma.sql`NOT ${shares}`;
      }
    }
    case 'date':
    case 'createdTime': {
      // "yyyy-mm-dd" texts sort like days, so they compare as text. A date-time cell is an ISO UTC time: its first 10
      // letters = the UTC day (ours: airtable.com uses the field's time zone).
      const day =
        field.type === 'createdTime'
          ? Prisma.sql`to_char("createdAt", 'YYYY-MM-DD')`
          : Prisma.sql`nullif(left(cells ->> ${key}, 10), '')`;
      const df = asDateFilter(value);
      if (!df) return Prisma.sql`false`;
      if (operator === 'isWithin') {
        const span = filterSpan(df, today);
        return span ? Prisma.sql`${day} BETWEEN ${span[0]}::text AND ${span[1]}::text` : Prisma.sql`false`;
      }
      const target = filterDay(df, today);
      return target ? compare(day, operator, Prisma.sql`${target}::text`) : Prisma.sql`false`;
    }
    default: {
      // text-like fields: any case (ours: airtable.com's case rule wasn't tested)
      const cell = Prisma.sql`lower(${text})`;
      const wantedText = Prisma.sql`lower(${value as string}::text)`;
      if (operator === 'contains') return Prisma.sql`strpos(${cell}, ${wantedText}) > 0`;
      if (operator === 'doesNotContain') return Prisma.sql`strpos(${cell}, ${wantedText}) = 0`;
      return compare(cell, operator, wantedText);
    }
  }
}