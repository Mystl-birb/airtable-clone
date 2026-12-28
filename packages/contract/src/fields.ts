import { z } from 'zod';

// ---- Lesson 27: one zod schema per field type ----
// A field has a type; the type decides two things:
//   1. its OPTIONS (settings saved on the field: a select's choices, a number's decimals...)
//   2. what a CELL in that column may hold (text, a number, true/false, a date...)
// The database stores both as free-form jsonb, so these schemas are the only thing that keeps them in shape.
// The API checks with them before writing (cell editing, lesson 35) and cleans with them when reading;
// the web app uses the same schemas for its forms. One source of truth, like a pydantic model shared by both sides.

// Airtable's field types, by the names its public API uses. A new base gets the first six (measured on
// airtable.com, lesson 26); number / checkbox / date are built in lessons 41-43; phone number / URL / email came
// with the CSV import (lesson 33c-3: its type menu offers them).
export const FIELD_TYPES = [
  'singleLineText', 'multilineText', 'singleCollaborator', 'singleSelect', 'multipleAttachments', 'aiText',
  'number', 'checkbox', 'date', 'phoneNumber', 'url', 'email',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

// One choice of a single select. id stays the same when the choice is renamed, so cells store the id.
// color: Airtable's choice colours are measured in lesson 42; until then any string.
const SelectChoice = z.object({
  id: z.string(),
  name: z.string().trim().min(1),
  color: z.string(),
});
export type SelectChoice = z.infer<typeof SelectChoice>;

// 1. OPTIONS per type. Option names follow Airtable's public API (number "precision" 0-8 decimals, date
// "dateFormat"); their defaults are measured with each type's lesson. Every option has a .default(), so an
// empty {} (what lesson 26 stored for every field) is valid for every type and gets the defaults filled in.
// z.object() drops keys it doesn't know, so junk saved in the jsonb never reaches the app.
export const fieldOptionsSchemas = {
  singleLineText: z.object({}),
  multilineText: z.object({}),
  singleCollaborator: z.object({}),
  singleSelect: z.object({ choices: z.array(SelectChoice).default([]) }),
  multipleAttachments: z.object({}),
  aiText: z.object({}),
  number: z.object({ precision: z.number().int().min(0).max(8).default(0) }),
  checkbox: z.object({}),
  date: z.object({ dateFormat: z.enum(['local', 'friendly', 'us', 'european', 'iso']).default('local') }),
  phoneNumber: z.object({}),
  url: z.object({}),
  email: z.object({}),
} satisfies Record<FieldType, z.ZodTypeAny>; // satisfies = "every type must have an entry" (a missing one won't compile)

// 2. CELL VALUE per type (an empty cell is simply missing / null, so null isn't listed here).
// The length limits are ours (airtable.com's are not visible).
const Attachment = z.object({ id: z.string(), url: z.string().url(), filename: z.string() });
export const cellValueSchemas = {
  singleLineText: z.string().max(10_000),
  multilineText: z.string().max(100_000),
  singleCollaborator: z.string(), // a user id
  singleSelect: z.string(), // a choice id (cellSchema() below also checks that the choice exists)
  multipleAttachments: z.array(Attachment),
  aiText: z.string(), // written by the AI, never typed by the user
  number: z.number().finite(), // finite = no Infinity / NaN (JSON can't even store them)
  checkbox: z.boolean(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24'), // ISO date, no time
  // Plain text like airtable.com's: it accepts any text in these too (the import offers them for every column)
  phoneNumber: z.string().max(1_000),
  url: z.string().max(10_000),
  email: z.string().max(1_000),
} satisfies Record<FieldType, z.ZodTypeAny>;
export type CellValue<T extends FieldType> = z.infer<(typeof cellValueSchemas)[T]>;

// A field = id/name/primary + a type, and options that MATCH that type. discriminatedUnion('type', ...) reads
// "type" first and then checks options with that type's schema, so TypeScript knows: if field.type is
// 'singleSelect', field.options.choices exists. Python comparison: a tagged union of pydantic models
// (Annotated[Union[...], Field(discriminator="type")]).
const fieldOf = <T extends FieldType>(type: T) =>
  z.object({
    id: z.string(),
    name: z.string(),
    isPrimary: z.boolean(),
    type: z.literal(type),
    options: fieldOptionsSchemas[type],
  });

export const FieldSummary = z.discriminatedUnion('type', [
  fieldOf('singleLineText'),
  fieldOf('multilineText'),
  fieldOf('singleCollaborator'),
  fieldOf('singleSelect'),
  fieldOf('multipleAttachments'),
  fieldOf('aiText'),
  fieldOf('number'),
  fieldOf('checkbox'),
  fieldOf('date'),
  fieldOf('phoneNumber'),
  fieldOf('url'),
  fieldOf('email'),
]);

export type FieldSummary = z.infer<typeof FieldSummary>;

// The schema for ONE cell of this field. Usually just the type's schema; a single select also needs the
// value to be one of THIS field's choices, which only the field itself knows.
export function cellSchema(field: FieldSummary): z.ZodTypeAny {
  if (field.type === 'singleSelect') {
    const ids = field.options.choices.map((choice) => choice.id);
    return cellValueSchemas.singleSelect.refine((id) => ids.includes(id), 'Not one of the choices');
  }
  return cellValueSchemas[field.type];
}

// A record's cells, cleaned for these fields: keys of fields that no longer exist are dropped, and so is a
// value of the wrong type (e.g. text left behind after a field became a number). Missing = empty cell.
export function cleanCells(fields: FieldSummary[], cells: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const field of fields) {
    const value = cells[field.id];
    if (value === undefined || value === null) continue;
    const result = cellSchema(field).safeParse(value);
    if (result.success) clean[field.id] = result.data;
  }
  return clean;
}