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
// with the CSV import (lesson 33c-3: its type menu offers them). Lesson 44b: createdTime (computed: its cells are
// never stored, the grid shows each record's createdAt).
export const FIELD_TYPES = [
  'singleLineText', 'multilineText', 'singleCollaborator', 'singleSelect', 'multipleAttachments', 'aiText',
  'number', 'checkbox', 'date', 'phoneNumber', 'url', 'email', 'createdTime', 'multipleSelects',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

// Lesson 42: the 40 colours of a select option, in the colour picker's order (measured, scratchpad base21/):
// 10 hues in 4 shades. Light and medium have dark text; dark and darker have white text, except cyan / teal /
// yellow dark (too bright for white). [background, white text?]. Python comparison: a dict of tuples.
export const CHOICE_COLORS = {
  blue: ['rgb(209, 226, 255)', false],
  cyan: ['rgb(196, 236, 255)', false],
  teal: ['rgb(193, 245, 240)', false],
  green: ['rgb(207, 245, 209)', false],
  yellow: ['rgb(255, 234, 182)', false],
  orange: ['rgb(255, 224, 204)', false],
  red: ['rgb(255, 212, 224)', false],
  pink: ['rgb(250, 210, 252)', false],
  purple: ['rgb(224, 218, 253)', false],
  gray: ['rgb(229, 233, 240)', false],
  blueMedium: ['rgb(160, 198, 255)', false],
  cyanMedium: ['rgb(136, 219, 255)', false],
  tealMedium: ['rgb(116, 235, 225)', false],
  greenMedium: ['rgb(154, 224, 149)', false],
  yellowMedium: ['rgb(255, 214, 107)', false],
  orangeMedium: ['rgb(255, 182, 142)', false],
  redMedium: ['rgb(255, 166, 193)', false],
  pinkMedium: ['rgb(247, 151, 239)', false],
  purpleMedium: ['rgb(191, 174, 252)', false],
  grayMedium: ['rgb(196, 199, 205)', false],
  blueDark: ['rgb(22, 110, 225)', true],
  cyanDark: ['rgb(57, 202, 255)', false],
  tealDark: ['rgb(1, 221, 213)', false],
  greenDark: ['rgb(4, 138, 14)', true],
  yellowDark: ['rgb(255, 186, 5)', false],
  orangeDark: ['rgb(213, 68, 1)', true],
  redDark: ['rgb(220, 4, 59)', true],
  pinkDark: ['rgb(221, 4, 168)', true],
  purpleDark: ['rgb(124, 55, 239)', true],
  grayDark: ['rgb(97, 102, 112)', true],
  blueDarker: ['rgb(13, 82, 172)', true],
  cyanDarker: ['rgb(15, 104, 162)', true],
  tealDarker: ['rgb(23, 114, 110)', true],
  greenDarker: ['rgb(0, 100, 0)', true],
  yellowDarker: ['rgb(175, 96, 2)', true],
  orangeDarker: ['rgb(170, 45, 0)', true],
  redDarker: ['rgb(177, 15, 65)', true],
  pinkDarker: ['rgb(171, 10, 131)', true],
  purpleDarker: ['rgb(98, 49, 174)', true],
  grayDarker: ['rgb(65, 69, 77)', true],
} as const satisfies Record<string, readonly [string, boolean]>;
export type ChoiceColor = keyof typeof CHOICE_COLORS;
export const CHOICE_COLOR_NAMES = Object.keys(CHOICE_COLORS) as [ChoiceColor, ...ChoiceColor[]];

// One choice of a single select. id stays the same when the choice is renamed, so cells store the id.
// Two choices may have the same name (measured: airtable.com allowed two "asdasd").
export const CHOICE_NAME_MAX = 255; // ours
const SelectChoice = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(CHOICE_NAME_MAX),
  color: z.enum(CHOICE_COLOR_NAMES),
});
export type SelectChoice = z.infer<typeof SelectChoice>;

// Lesson 41: a number's formatting, as airtable.com's Number form offers it (measured, scratchpad base20/).
// separators: which characters group thousands and mark decimals ("local" = the browser's own, en-US: 1,000,000.00).
// abbreviation: divide by a thousand / million / billion and add K / M / B (1234567 with K → 1,234.6K).
export const NUMBER_SEPARATORS = ['local', 'commaPeriod', 'periodComma', 'spaceComma', 'spacePeriod'] as const;
export const NUMBER_ABBREVIATIONS = ['none', 'thousand', 'million', 'billion'] as const;

// Lesson 42: a checkbox's style = one of 7 icons in one of 10 colours (measured: the Style picker's 7 x 10 grid,
// in its order). The colour is the hue's dark shade (green = rgb(4, 138, 14), as in the select colours above).
export const CHECKBOX_ICONS = ['check', 'xCheckbox', 'star', 'heart', 'thumbsUp', 'flag', 'dot'] as const;
export const CHECKBOX_COLORS = [
  'green',
  'teal',
  'cyan',
  'blue',
  'purple',
  'pink',
  'red',
  'orange',
  'yellow',
  'gray',
] as const;
export const checkboxColor = (color: (typeof CHECKBOX_COLORS)[number]) => CHOICE_COLORS[`${color}Dark`][0];

// Lesson 43: the date field's lists, in airtable.com's order (measured): "Local (12/29/2026)", "Friendly (December
// 29, 2026)", "US (12/29/2026)", "European (29/12/2026)", "ISO (2026-12-29)"; "12 hour (8:36am)", "24 hour (08:36)"
export const DATE_FORMATS = ['local', 'friendly', 'us', 'european', 'iso'] as const;
export const TIME_FORMATS = ['12hour', '24hour'] as const;

// A real calendar day written yyyy-mm-dd. The regex alone would take 2026-02-30; Date rolls that over to March 2,
// so the day must come back unchanged from Date. Python comparison: date.fromisoformat(value) not raising.
export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// 1. OPTIONS per type. Option names follow Airtable's public API (number "precision" 0-8 decimals, date
// "dateFormat"); their defaults are measured with each type's lesson. Every option has a .default(), so an
// empty {} (what lesson 26 stored for every field) is valid for every type and gets the defaults filled in.
// z.object() drops keys it doesn't know, so junk saved in the jsonb never reaches the app.
export const fieldOptionsSchemas = {
  // Lesson 41: defaultValue = what a NEW record gets in this cell (measured: existing rows stay empty)
  singleLineText: z.object({ defaultValue: z.string().max(10_000).optional() }),
  multilineText: z.object({}),
  // Lesson 44b (measured: "Allow adding multiple users" off, "Notify users with base access when they're added" on).
  // notify is stored but sends nothing (ours: no e-mails). defaultValue = CURRENT_USER or a user id: the user a NEW
  // record gets ("Default option" dropdown: "Current user" token, then the base's users).
  singleCollaborator: z.object({
    allowMultiple: z.boolean().default(false),
    notify: z.boolean().default(true),
    defaultValue: z.string().optional(),
  }),
  // Lesson 42: defaultValue = a choice id, the option a NEW record gets (measured: the new row got "asdasd")
  singleSelect: z.object({ choices: z.array(SelectChoice).max(1000).default([]), defaultValue: z.string().optional() }),
  // Lesson 44b (measured, scratchpad base24/ w290-w306): the single select's options, but the default is a LIST of
  // choice ids (the form's Default box takes several options)
  multipleSelects: z.object({
    choices: z.array(SelectChoice).max(1000).default([]),
    defaultValue: z.array(z.string()).max(1000).optional(),
  }),
  // Lesson 44b: the form's Format dropdown shows "Files" (measured; the other formats weren't captured: ours, only one)
  multipleAttachments: z.object({ format: z.enum(['files']).default('files') }),
  aiText: z.object({}),
  // precision 1 = airtable.com's default for a new number field (measured "1 (1.0)"); the rest: lesson 41
  number: z.object({
    precision: z.number().int().min(0).max(8).default(1),
    separators: z.enum(NUMBER_SEPARATORS).default('local'),
    showThousandsSeparator: z.boolean().default(true),
    abbreviation: z.enum(NUMBER_ABBREVIATIONS).default('none'),
    allowNegative: z.boolean().default(false),
    defaultValue: z.number().finite().optional(),
  }),
  // Lesson 42: icon + colour (default: a green check, measured); defaultValue true = new records start ticked
  checkbox: z.object({
    icon: z.enum(CHECKBOX_ICONS).default('check'),
    color: z.enum(CHECKBOX_COLORS).default('green'),
    defaultValue: z.boolean().optional(),
  }),
  // Lesson 43: every switch starts off (measured: a new date field's form). sameTimeZone is stored but changes
  // nothing yet (ours: its time zone list wasn't captured); showTimeZone adds "+07" after the time
  date: z.object({
    dateFormat: z.enum(DATE_FORMATS).default('local'),
    includeTime: z.boolean().default(false),
    timeFormat: z.enum(TIME_FORMATS).default('12hour'),
    sameTimeZone: z.boolean().default(false),
    showTimeZone: z.boolean().default(false),
    defaultToday: z.boolean().default(false),
  }),
  phoneNumber: z.object({}),
  url: z.object({}),
  email: z.object({}),
  // Lesson 44b: the date settings without a default (measured form: Date format, Include time, Time format, "Use the
  // same time zone for all collaborators", Time zone "GMT/UTC", Display time zone). includeTime starts on (ours:
  // the capture only edited an existing field). timeZone = an IANA name like "Asia/Ho_Chi_Minh"; used only when
  // sameTimeZone is on (everyone then sees that zone's clock), otherwise each viewer's own zone.
  createdTime: z.object({
    dateFormat: z.enum(DATE_FORMATS).default('local'),
    includeTime: z.boolean().default(true),
    timeFormat: z.enum(TIME_FORMATS).default('12hour'),
    sameTimeZone: z.boolean().default(false),
    timeZone: z.string().max(100).default('UTC'),
    showTimeZone: z.boolean().default(false),
  }),
} satisfies Record<FieldType, z.ZodTypeAny>; // satisfies = "every type must have an entry" (a missing one won't compile)

// 2. CELL VALUE per type (an empty cell is simply missing / null, so null isn't listed here).
// The length limits are ours (airtable.com's are not visible).
// Lesson 44b: url = where the API serves the file ("/api/attachments/<table>/<id>/<name>", a path on our own site,
// so not z.string().url(), which wants https://...); size in bytes and the MIME type come from the upload.
export const Attachment = z.object({
  id: z.string(),
  url: z.string().max(2_000),
  filename: z.string().max(255),
  size: z.number().int().min(0).optional(),
  type: z.string().max(255).optional(),
});
export type Attachment = z.infer<typeof Attachment>;
export const ATTACHMENT_MAX_BYTES = 50 * 1024 * 1024; // ours (the web proxy lets 60 MB through)
// Lesson 44b: the "Default option" value meaning "whoever adds the record" (airtable.com's "Current user" token)
export const CURRENT_USER = 'currentUser';
export const cellValueSchemas = {
  singleLineText: z.string().max(10_000),
  multilineText: z.string().max(100_000),
  // a user id; Lesson 44b: a list of user ids when the field allows multiple users (either is kept, so turning the
  // switch on or off later keeps the people: the cell shows what it can)
  singleCollaborator: z.union([z.string(), z.array(z.string()).min(1).max(100)]),
  singleSelect: z.string(), // a choice id (cellSchema() below also checks that the choice exists)
  multipleAttachments: z.array(Attachment),
  aiText: z.string(), // written by the AI, never typed by the user
  number: z.number().finite(), // finite = no Infinity / NaN (JSON can't even store them)
  checkbox: z.boolean(),
  // Lesson 43: a day "2026-12-24" (a field without time), or a moment in UTC "2026-12-24T01:36:00.000Z" (with time),
  // the two forms of airtable.com's public API. Either is accepted in either field, so turning "Include time" on or
  // off later keeps the values (the cell shows what it can).
  date: z
    .string()
    .refine((v) => isIsoDate(v) || z.string().datetime().safeParse(v).success, 'Use a date like 2026-12-24'),
  // Plain text like airtable.com's: it accepts any text in these too (the import offers them for every column)
  phoneNumber: z.string().max(1_000),
  url: z.string().max(10_000),
  email: z.string().max(1_000),
  multipleSelects: z.array(z.string()).min(1).max(1000), // choice ids, in the order they were added (lesson 44b)
  createdTime: z.never(), // computed: nothing may be stored (cleanCells drops leftovers, updateCell answers 400)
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
  fieldOf('createdTime'),
  fieldOf('multipleSelects'),
]);

export type FieldSummary = z.infer<typeof FieldSummary>;

// The schema for ONE cell of this field. Usually just the type's schema; a single select also needs the
// value to be one of THIS field's choices, which only the field itself knows.
export function cellSchema(field: FieldSummary): z.ZodTypeAny {
  if (field.type === 'singleSelect') {
    const ids = field.options.choices.map((choice) => choice.id);
    return cellValueSchemas.singleSelect.refine((id) => ids.includes(id), 'Not one of the choices');
  }
  // Lesson 44b: every id one of the choices, each once
  if (field.type === 'multipleSelects') {
    const ids = field.options.choices.map((choice) => choice.id);
    return cellValueSchemas.multipleSelects.refine(
      (list) => list.every((id) => ids.includes(id)) && new Set(list).size === list.length,
      'Not one of the choices',
    );
  }
  return cellValueSchemas[field.type];
}

// Lesson 41: the cells a new record starts with: every field's defaultValue (fields without one stay empty).
// Python comparison: {f.id: f.options.default_value for f in fields if f.options.default_value is not None}
// Lesson 43: today = the day in the USER's time zone (the browser sends it, the server can't know it); a date field
// with "Default to Current date" gets that day, or this moment if it includes time.
// Lesson 44b: userId = who adds the record (the "Current user" default).
export function defaultCells(fields: FieldSummary[], today?: string, userId?: string): Record<string, unknown> {
  const now = new Date();
  const cells: Record<string, unknown> = {};
  for (const field of fields) {
    if ((field.type === 'singleLineText' || field.type === 'number') && field.options.defaultValue !== undefined) {
      cells[field.id] = field.options.defaultValue;
    }
    // Lesson 42: a ticked default box; a default option that still exists (it may have been removed since)
    if (field.type === 'checkbox' && field.options.defaultValue) cells[field.id] = true;
    if (field.type === 'singleSelect') {
      const id = field.options.defaultValue;
      if (id && field.options.choices.some((c) => c.id === id)) cells[field.id] = id;
    }
    if (field.type === 'multipleSelects' && field.options.defaultValue) {
      const kept = field.options.defaultValue.filter((id) => field.options.choices.some((c) => c.id === id));
      if (kept.length) cells[field.id] = kept;
    }
    if (field.type === 'singleCollaborator' && field.options.defaultValue) {
      const id = field.options.defaultValue === CURRENT_USER ? userId : field.options.defaultValue;
      if (id) cells[field.id] = field.options.allowMultiple ? [id] : id;
    }
    if (field.type === 'date' && field.options.defaultToday) {
      cells[field.id] = field.options.includeTime ? now.toISOString() : today ?? now.toISOString().slice(0, 10);
    }
  }
  return cells;
}

// Lesson 42: the colour a new option gets: the first colour, in the picker's order, that no option uses yet; when
// all 40 are taken, round again. Measured: options 1 and 2 got blue and cyan, and a third (next to green and
// redDark) got blue. An option added from a cell got greenMedium on airtable.com: that rule wasn't seen, so the
// cell uses this one too (ours).
export function nextChoiceColor(choices: { color: ChoiceColor }[]): ChoiceColor {
  const used = new Set(choices.map((c) => c.color));
  return CHOICE_COLOR_NAMES.find((c) => !used.has(c)) ?? CHOICE_COLOR_NAMES[choices.length % CHOICE_COLOR_NAMES.length];
}

// Lesson 41: a number as its field shows it (the grid's cells, the form's "Example: 3,456.0"). Measured:
// 1234567 with 2 decimals → "1,234,567.00"; -3.456 → "-3.46"; 1234567 with Thousand → "1,234.6K".
// toFixed rounds to the decimals; the thousands are grouped by hand with the chosen characters.
const SEPARATOR_CHARS: Record<Exclude<NumberOptions['separators'], 'local'>, [string, string]> = {
  commaPeriod: [',', '.'],
  periodComma: ['.', ','],
  spaceComma: [' ', ','],
  spacePeriod: [' ', '.'],
};
const ABBREVIATION: Record<NumberOptions['abbreviation'], [number, string]> = {
  none: [1, ''],
  thousand: [1e3, 'K'],
  million: [1e6, 'M'],
  billion: [1e9, 'B'],
};
type NumberOptions = z.infer<(typeof fieldOptionsSchemas)['number']>;

// The browser's own separators for "Local": Intl formats 1000.5 and we read back which characters it used
function localSeparators(): [string, string] {
  const parts = new Intl.NumberFormat().formatToParts(1000.5);
  return [parts.find((p) => p.type === 'group')?.value ?? ',', parts.find((p) => p.type === 'decimal')?.value ?? '.'];
}

export function formatNumber(value: number, options: NumberOptions): string {
  const [divisor, suffix] = ABBREVIATION[options.abbreviation];
  const fixed = (Math.abs(value) / divisor).toFixed(options.precision);
  const [whole, decimals] = fixed.split('.');
  const [group, point] = options.separators === 'local' ? localSeparators() : SEPARATOR_CHARS[options.separators];
  // \B(?=(\d{3})+$) = every spot inside the digits with a multiple of 3 digits after it: 1234567 → 1,234,567
  const grouped = options.showThousandsSeparator ? whole.replace(/\B(?=(\d{3})+$)/g, group) : whole;
  const sign = value < 0 && Number(fixed) !== 0 ? '-' : ''; // -0.001 with 2 decimals shows 0.00, not -0.00
  return sign + grouped + (decimals ? point + decimals : '') + suffix;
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
