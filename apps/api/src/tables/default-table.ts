import type { Prisma } from '@prisma/client';
import type { FieldType } from '@airtable/contract';

// What a brand-new base contains on airtable.com (measured, lesson 26): "Table 1" with these 6 fields in this
// order and 3 empty records. The migration 20261224170000 gave every older base the same table in SQL.
// Status starts with no choices: airtable.com's default choices were not captured (lesson 42 measures them).
const DEFAULT_FIELDS: { name: string; type: FieldType }[] = [
  { name: 'Name', type: 'singleLineText' },
  { name: 'Notes', type: 'multilineText' },
  { name: 'Assignee', type: 'singleCollaborator' },
  { name: 'Status', type: 'singleSelect' },
  { name: 'Attachments', type: 'multipleAttachments' },
  { name: 'Attachment Summary', type: 'aiText' },
];

// A "nested create" for prisma.base.create({ data: { ..., tables: { create: defaultTable() } } }):
// Prisma inserts the base, the table, its 6 fields and 3 records in ONE transaction, so a base can never
// exist half-made. Prisma.TableCreateWithoutBaseInput = "a table, minus baseId" (the base fills it in).
// Lesson 29: "+ Add or import" → Start from scratch makes the same table with another name and tab position,
// so both are parameters now; the defaults keep the new-base call above unchanged.
// Lesson 30b: every new table also gets its first view, "Grid view" (airtable.com's name for it).
export function defaultTable(name = 'Table 1', position = 0): Prisma.TableCreateWithoutBaseInput {
  return {
    name,
    position,
    fields: {
      create: DEFAULT_FIELDS.map((field, i) => ({ ...field, isPrimary: i === 0, position: i })),
    },
    records: {
      create: [0, 1, 2].map((position) => ({ position })), // cells default to {} = every cell empty
    },
    views: {
      create: [{ name: 'Grid view', position: 0 }],
    },
  };
}