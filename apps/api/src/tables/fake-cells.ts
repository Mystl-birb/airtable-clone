import { Prisma } from '@prisma/client';
import type { FieldSummary } from '@airtable/contract';

// Lesson 33: the SQL expression that builds ONE fake row's cells, for the 100k generator. Postgres runs it once per
// row of generate_series(0, count - 1), whose number is `n`, so 100k rows are made inside the database in one
// statement (no 100k-row JSON body, no 100k INSERTs). Python comparison: a list comprehension that runs in Postgres.
//
// Every value matches its field's cell schema (fields.ts), so cleanCells keeps them all:
//   text → "Ava Nguyen", long text → "Note for row 12", number → 0-999, checkbox → true/false,
//   date → a 2026 date "YYYY-MM-DD", single select → one of the field's choices (none if it has no choices).
// Users, attachments and AI fields stay empty (no fake people, files or AI output).
//
// Field ids and the name lists are sent as query PARAMETERS (${...} in Prisma.sql), never pasted into the SQL text,
// so a strange field id can't break or inject into the query.
const FIRST = ['Ava', 'Liam', 'Mia', 'Noah', 'Emma', 'Lucas', 'Zoe', 'Ethan', 'Lily', 'Leo', 'Chloe', 'Mason'];
const LAST = ['Nguyen', 'Smith', 'Tran', 'Garcia', 'Kim', 'Brown', 'Le', 'Lopez', 'Pham', 'Wilson', 'Patel', 'Clark'];

// One random item of a text array: arrays in Postgres start at 1, random() is 0 ≤ x < 1
function pick(items: string[]): Prisma.Sql {
  return Prisma.sql`(${items}::text[])[1 + floor(random() * ${items.length})::int]`;
}

// `start` = the first new row's position, so "Note for row N" matches the row number the grid shows
function fakeValue(field: FieldSummary, start: Prisma.Sql): Prisma.Sql | null {
  switch (field.type) {
    case 'singleLineText':
      return Prisma.sql`${pick(FIRST)} || ' ' || ${pick(LAST)}`;
    case 'multilineText':
      return Prisma.sql`'Note for row ' || (${start} + n + 1)`;
    case 'number':
      return Prisma.sql`floor(random() * 1000)::int`;
    case 'checkbox':
      return Prisma.sql`random() < 0.5`;
    case 'date':
      return Prisma.sql`(date '2026-01-01' + floor(random() * 365)::int)::text`;
    case 'phoneNumber':
      return Prisma.sql`'(415) 555-' || lpad(floor(random() * 10000)::int::text, 4, '0')`;
    case 'url':
      return Prisma.sql`'https://example.com/' || (${start} + n + 1)`;
    case 'email':
      return Prisma.sql`'person' || (${start} + n + 1) || '@example.com'`;
    case 'singleSelect':
      return field.options.choices.length ? pick(field.options.choices.map((c) => c.id)) : null;
    case 'multipleSelects': // lesson 44b: a list with one random option (ours)
      return field.options.choices.length
        ? Prisma.sql`jsonb_build_array(${pick(field.options.choices.map((c) => c.id))})`
        : null;
    case 'singleCollaborator':
    case 'multipleAttachments':
    case 'aiText':
    case 'createdTime': // lesson 44b: computed from the record, never stored
      return null;
  }
}

// '{}' || {"<field id>": value} || {"<field id>": value} ... (|| merges two jsonb objects). One small object per
// field instead of one jsonb_build_object call: Postgres functions take at most 100 arguments (50 fields).
export function fakeCellsSql(fields: FieldSummary[], start: Prisma.Sql): Prisma.Sql {
  const parts = fields.flatMap((field) => {
    const value = fakeValue(field, start);
    return value ? [Prisma.sql`jsonb_build_object(${field.id}::text, ${value})`] : [];
  });
  return Prisma.join([Prisma.sql`'{}'::jsonb`, ...parts], ' || ');
}