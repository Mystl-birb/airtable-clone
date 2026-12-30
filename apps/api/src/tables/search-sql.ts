import { Prisma, type PrismaClient } from '@prisma/client';
import { TEST_COLLABORATOR, type FieldSummary } from '@airtable/contract';

// Lesson 49: Find in view. airtable.com finds a piece of text ANYWHERE inside a cell ("atel" finds "Patel"), so
// this is substring search, not word search. A plain LIKE '%atel%' has to read every row; a trigram index makes it
// fast: pg_trgm cuts text into 3-letter pieces ("pat", "ate", "tel") and the GIN index lists which rows contain
// each piece, so Postgres only looks at rows that have all the pieces of the search text.
// The index is on the WHOLE cells jsonb as lowercase text, so one index covers every field of every table.
// Created when the API starts (like lesson 46's sort indexes: at runtime, so Prisma's schema never drifts).
// Not awaited: the API doesn't wait for it; until it exists the search still works, just slower.
// Python comparison: like running a Django RunSQL("CREATE INDEX ... USING gin (... gin_trgm_ops)") migration.
export function ensureSearchIndex(prisma: PrismaClient): void {
  void (async () => {
    try {
      await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      await prisma.$executeRawUnsafe(
        'CREATE INDEX IF NOT EXISTS "Record_search_trgm" ON "Record" USING gin (lower(cells::text) gin_trgm_ops)',
      );
    } catch (e) {
      console.error('Search index not created:', e instanceof Error ? e.message : e);
    }
  })();
}

// LIKE treats \ % _ as special: escape them so "50%" means the characters 5 0 %
const likeEscape = (s: string) => s.replace(/[\\%_]/g, '\\$&');

// Two pieces of SQL for one search text:
// - prefilter: the cheap test the index answers ("does this row's jsonb text contain it anywhere?"). It can say yes
//   for the wrong reason (the text is inside a field ID or a key), so…
// - fieldIds: per field, the exact test; the array of the field ids that really match (empty = drop the row).
// Field ids go in as PARAMETERS (${...}), never pasted into the SQL: no injection.
// null = no field can match (nothing to search).
export function searchMatchSql(q: string, fields: FieldSummary[]): { fieldIds: Prisma.Sql; prefilter: Prisma.Sql } | null {
  const needle = q.toLowerCase();
  const cases: Prisma.Sql[] = [];
  const byId: Prisma.Sql[] = []; // matches the prefilter can't see (the cell holds ids, the user sees names)
  for (const field of fields) {
    const key = Prisma.sql`${field.id}::text`;
    let match: Prisma.Sql | null = null;
    switch (field.type) {
      case 'singleLineText':
      case 'multilineText':
      case 'phoneNumber':
      case 'url':
      case 'email':
      case 'aiText':
      case 'number': // ours: the stored number ("1234.5"), not the formatted "1,234.50"
      case 'date': // ours: the stored "2026-12-30", not the shown "12/30/2026"
        match = Prisma.sql`strpos(lower(cells ->> ${key}), ${needle}) > 0`;
        break;
      case 'singleSelect':
      case 'multipleSelects': {
        // the options whose NAME contains the text → their ids; a cell matches when it holds one of them.
        // jsonb_exists_any (the ?| operator) works on one id ("abc") and on a list (["abc","def"]): checked.
        const ids = field.options.choices.filter((c) => c.name.toLowerCase().includes(needle)).map((c) => c.id);
        if (ids.length > 0) match = Prisma.sql`jsonb_exists_any(cells -> ${key}, ${ids}::text[])`;
        break;
      }
      case 'singleCollaborator': {
        const ids = [TEST_COLLABORATOR].filter((u) => u.name.toLowerCase().includes(needle)).map((u) => u.id);
        if (ids.length > 0) match = Prisma.sql`jsonb_exists_any(cells -> ${key}, ${ids}::text[])`;
        break;
      }
      case 'multipleAttachments':
        // CASE, not AND: Postgres may evaluate AND's sides in any order, and jsonb_array_elements fails on a non-list
        match = Prisma.sql`CASE WHEN jsonb_typeof(cells -> ${key}) = 'array' THEN EXISTS (
          SELECT 1 FROM jsonb_array_elements(cells -> ${key}) a WHERE strpos(lower(a ->> 'filename'), ${needle}) > 0
        ) ELSE false END`;
        break;
      // checkbox / createdTime: nothing to search (ours)
    }
    if (!match) continue;
    cases.push(Prisma.sql`CASE WHEN ${match} THEN ${field.id} END`);
    if (field.type === 'singleSelect' || field.type === 'multipleSelects' || field.type === 'singleCollaborator') {
      byId.push(match);
    }
  }
  if (cases.length === 0) return null;
  // cells::text is JSON: a quote in a value is written \" there, so the text is JSON-escaped the same way first
  const pattern = `%${likeEscape(JSON.stringify(needle).slice(1, -1))}%`;
  const text = Prisma.sql`lower(cells::text) LIKE ${pattern}`;
  return {
    fieldIds: Prisma.sql`array_remove(ARRAY[${Prisma.join(cases)}]::text[], NULL)`,
    prefilter: byId.length ? Prisma.sql`(${text} OR ${Prisma.join(byId, ' OR ')})` : text,
  };
}