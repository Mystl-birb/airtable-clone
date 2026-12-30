import { Prisma } from '@prisma/client';
import { activeConditions, parseFilterParam, type ActiveCondition, type FieldSummary } from '@airtable/contract';

// Lesson 47a: filtering in Postgres (the browser never has all 100k rows). The active conditions become ONE
// WHERE, joined by AND or OR. Unlike sort-sql.ts, field ids and values are PARAMETERS ($1, $2...), never SQL
// text: a filter needs no expression index, so nothing has to be written into the SQL.
export type FilterSql = { where: Prisma.Sql | null } | { error: string };

export function filterWhereSql(param: string | undefined, fields: FieldSummary[]): FilterSql {
  if (!param) return { where: null };
  const filters = parseFilterParam(param);
  if (!filters) return { error: 'That filter is not valid' };
  const active = activeConditions(filters, fields);
  if (active.length === 0) return { where: null };
  const parts = active.map((c) => Prisma.sql`(${conditionSql(c)})`);
  return { where: Prisma.join(parts, filters.conjunction === 'or' ? ' OR ' : ' AND ') };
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

function conditionSql({ field, operator, value }: ActiveCondition): Prisma.Sql {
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
      // One option id (a string) or several (an array): both become an array, then "does it share an id with
      // the wanted ones?". Python comparison: bool(set(cell_ids) & set(wanted))
      const list = Prisma.sql`(CASE jsonb_typeof(cells -> ${key})
        WHEN 'array' THEN cells -> ${key}
        WHEN 'string' THEN jsonb_build_array(cells -> ${key})
        ELSE '[]'::jsonb END)`;
      const wanted = JSON.stringify(Array.isArray(value) ? value : [value]);
      const shares = Prisma.sql`EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(${list}) AS a(v)
        JOIN jsonb_array_elements_text(${wanted}::jsonb) AS b(v) USING (v))`;
      return operator === 'is' || operator === 'isAnyOf' ? shares : Prisma.sql`NOT ${shares}`;
    }
    case 'date':
    case 'createdTime': {
      // "yyyy-mm-dd" texts sort like days, so they compare as text. A date-time cell is an ISO UTC time: its
      // first 10 letters = the UTC day (ours: airtable.com uses the field's time zone).
      const day =
        field.type === 'createdTime'
          ? Prisma.sql`to_char("createdAt", 'YYYY-MM-DD')`
          : Prisma.sql`nullif(left(cells ->> ${key}, 10), '')`;
      return compare(day, operator, Prisma.sql`${value as string}::text`);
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