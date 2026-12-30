import { Prisma, type PrismaClient } from '@prisma/client';
import { GROUP_MAX, parseSortParam, type FieldSummary, type SortSpec } from '@airtable/contract';

// Lesson 46: sorting in Postgres (the browser never has all 100k rows, so it can't sort them).
// A cell lives in the jsonb `cells` column under its field id, so "sort by Name" means
//   ORDER BY lower(cells ->> 'fldName') ASC, position ASC
// The field id is written INTO the SQL text (not sent as a $1 parameter). Postgres only uses an expression
// index when the query has the very same expression, and with a parameter it can't know that. That's safe only
// because every id is (1) one of this table's own fields and (2) letters, digits, _ and - only.
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

// A text as an SQL literal: it's → 'it''s' (a quote is doubled). Python comparison: "'" + s.replace("'", "''") + "'"
const literal = (text: string) => `'${text.replace(/'/g, "''")}'`;

// What a field is sorted by, and the index that makes it fast (none for selects / attachments: their expression
// holds the option list, which changes, so ours leaves them unindexed)
type SortKey = { sql: string; index?: { name: string; sql: string } };

function sortKey(field: FieldSummary): SortKey {
  const id = literal(field.id);
  switch (field.type) {
    case 'number':
    case 'date': {
      // jsonb compares numbers as numbers, and "yyyy-mm-dd" / ISO times as text, which is also time order
      const json = `(cells -> ${id})`;
      return { sql: json, index: { name: `Record_sort_j_${field.id}`, sql: json } };
    }
    case 'checkbox': {
      // ticked = true is stored, unticked = no key: false sorts before true, so ☐ → ☑ is ascending
      const ticked = `((cells ->> ${id}) IS NOT NULL)`;
      return { sql: ticked, index: { name: `Record_sort_b_${field.id}`, sql: ticked } };
    }
    case 'createdTime':
      return { sql: '"createdAt"', index: { name: 'Record_sort_createdAt', sql: '"createdAt"' } };
    case 'singleSelect':
    case 'multipleSelects': {
      // the option order of the field ("First → Last"), not the names; a multiple select by its first option
      const choices = field.options.choices.map((c) => literal(c.id)).join(', ');
      const value = field.type === 'singleSelect' ? `cells ->> ${id}` : `cells -> ${id} ->> 0`;
      return { sql: `array_position(ARRAY[${choices}]::text[], ${value})` };
    }
    case 'multipleAttachments':
      return { sql: `lower(cells -> ${id} -> 0 ->> 'filename')` }; // ours: by the first file's name
    default: {
      // every text-like type (and the user id): case-insensitive like airtable.com's A → Z
      const text = `lower(cells ->> ${id})`;
      return { sql: text, index: { name: `Record_sort_t_${field.id}`, sql: text } };
    }
  }
}

// ?sort=... → the ORDER BY list, or null = no sort (the old position order). Sorts of unknown fields are skipped
// (an old cache can still name a deleted field). The last key is position in the FIRST sort's direction, so ties
// keep a fixed order and a descending sort can read its index backwards. Empty cells: Postgres's default (last
// for ASC, first for DESC), the order the index is stored in (ours: airtable.com's empty-cell order not measured).
export function sortOrderSql(param: string | undefined, fields: FieldSummary[]): Prisma.Sql | null {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const sorts = parseSortParam(param).filter((s) => byId.has(s.fieldId) && SAFE_ID.test(s.fieldId));
  if (sorts.length === 0) return null;
  const dir = (s: SortSpec) => (s.direction === 'asc' ? 'ASC' : 'DESC');
  const keys = sorts.map((s) => `${sortKey(byId.get(s.fieldId)!).sql} ${dir(s)}`);
  keys.push(`position ${dir(sorts[0])}`);
  return Prisma.raw(keys.join(', '));
}

// The HIGH LOAD part: one btree index per sorted field, made when the sort is applied:
//   ("tableId", <the sort expression>, position)
// With it a sorted page of 100k rows took 3–143 ms (tested on the local DB); without it 130–600 ms (Postgres sorted
// every row for every page). IF NOT EXISTS = the second time costs nothing. Building one takes ~1 s on 100k rows.
// A failure is only logged: the sort still works, just slower.
export async function ensureSortIndexes(prisma: PrismaClient, sorts: SortSpec[], fields: FieldSummary[]) {
  const byId = new Map(fields.map((f) => [f.id, f]));
  for (const s of sorts) {
    const field = byId.get(s.fieldId);
    const index = field && SAFE_ID.test(field.id) ? sortKey(field).index : undefined;
    if (!index) continue;
    try {
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS "${index.name}" ON "Record" ("tableId", ${index.sql}, position)`,
      );
    } catch (error) {
      console.error('Could not create the sort index', index.name, error instanceof Error ? error.message : error);
    }
  }
}

// Lesson 48: the parts of the groups query (GET /tables/:id/groups) for ?groups=... (the view's group levels):
//   SELECT <one stored value per level>, count(*), <sum of each number field> FROM "Record" WHERE ...
//   GROUP BY <level keys> ORDER BY <level keys + directions>
// Each level's key is the SAME expression its sort uses (sortKey), in the same direction, so the groups come in
// exactly the order of the rows in the pages (which are sorted by the levels first): group 1 = the first count rows,
// group 2 = the next ones, and so on. That's also why ours groups text case-insensitively ("Apple" = "apple") and a
// multiple select by its first option (the sort's rules; airtable.com not measured). The value shown in the header
// is one row's stored value (the first one Postgres meets). null = levels not usable (unknown fields).
export function groupQueryParts(param: string | undefined, fields: FieldSummary[]) {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const levels = parseSortParam(param)
    .filter((s) => byId.has(s.fieldId) && SAFE_ID.test(s.fieldId))
    .slice(0, GROUP_MAX);
  if (levels.length === 0) return null;
  const keys = levels.map((s, i) => `${sortKey(byId.get(s.fieldId)!).sql} AS k${i}`);
  const values = levels.map((s) =>
    byId.get(s.fieldId)!.type === 'createdTime'
      ? `to_jsonb((array_agg("createdAt"))[1])`
      : `(array_agg(cells -> ${literal(s.fieldId)}))[1]`,
  );
  // the sums: numbers only (jsonb_typeof), as float8 (JSON numbers); jsonb_build_object takes at most 100 arguments,
  // so at most 50 number fields (ours)
  const numbers = fields.filter((f) => f.type === 'number' && SAFE_ID.test(f.id)).slice(0, 50);
  const sums = numbers.length
    ? `jsonb_build_object(${numbers
        .map((f) => {
          const id = literal(f.id);
          return `${id}, sum(CASE WHEN jsonb_typeof(cells -> ${id}) = 'number' THEN (cells ->> ${id})::float8 END)`;
        })
        .join(', ')})`
    : `'{}'::jsonb`;
  return {
    select: Prisma.raw(`jsonb_build_array(${values.join(', ')}) AS "values", count(*)::int AS count, ${sums} AS sums, ${keys.join(', ')}`),
    groupBy: Prisma.raw(levels.map((_, i) => `k${i}`).join(', ')),
    orderBy: Prisma.raw(levels.map((s, i) => `k${i} ${s.direction === 'asc' ? 'ASC' : 'DESC'}`).join(', ')),
  };
}
