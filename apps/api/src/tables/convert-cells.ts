import { randomUUID } from 'node:crypto';
import {
  CHOICE_NAME_MAX,
  cellSchema,
  nextChoiceColor,
  type FieldSummary,
  type SelectChoice,
} from '@airtable/contract';

// Lesson 44: what a cell becomes when its field changes type (Edit field → another type → Save).
// Two steps: the old value → text (what the cell showed), then that text → a value of the new type. A text that
// doesn't fit the new type empties the cell: "Converting to this field type may clear cell data in this field."
// Python comparison: def convert(old_field, new_field, value) -> new_value | None.

// Step 1: the old value as text, or null if there is none (an empty cell, a user id, junk)
function cellToText(field: FieldSummary, value: unknown): string | null {
  switch (field.type) {
    case 'singleSelect':
      return field.options.choices.find((c) => c.id === value)?.name ?? null; // the option's NAME, not its id
    case 'multipleSelects': {
      // lesson 44b: the names joined with ", " (ours), so text → multiple select splits them again
      const names = Array.isArray(value)
        ? value.map((id) => field.options.choices.find((c) => c.id === id)?.name).filter(Boolean)
        : [];
      return names.join(', ') || null;
    }
    case 'number':
      return typeof value === 'number' ? String(value) : null; // the raw number, not "1,234.0" (ours)
    case 'checkbox':
      return value === true ? 'checked' : null; // ours: airtable.com's word wasn't captured
    case 'multipleAttachments':
      // the file names, "a.png, b.pdf" (ours)
      return Array.isArray(value)
        ? value.map((a: { filename?: unknown }) => a?.filename).filter((f) => typeof f === 'string').join(', ') ||
            null
        : null;
    case 'singleCollaborator':
      return null; // a user id means nothing as text (ours)
    default:
      return typeof value === 'string' && value !== '' ? value : null;
  }
}

// Texts that tick a checkbox (ours). A number other than 0 ticks it too.
const TRUE_WORDS = new Set(['checked', 'true', 'yes', 'y', 'x', 'on', '✓', '✔']);

// Step 2: text → a value of the new type, or undefined = the cell is emptied.
// choiceIds: a single select's option ids by name (see addChoices).
function textToCell(field: FieldSummary, text: string, choiceIds: Map<string, string>): unknown {
  const t = text.trim();
  let value: unknown;
  switch (field.type) {
    case 'number': {
      const n = Number(t.replace(/[,\s]/g, '')); // "1,234.5" → 1234.5
      value = t && Number.isFinite(n) ? n : undefined; // Number('') is 0: an empty text must not become 0
      break;
    }
    case 'checkbox': {
      const n = Number(t);
      value = TRUE_WORDS.has(t.toLowerCase()) || (t !== '' && Number.isFinite(n) && n !== 0) ? true : undefined;
      break;
    }
    case 'singleSelect':
      value = choiceIds.get(t.slice(0, CHOICE_NAME_MAX));
      break;
    case 'multipleSelects': {
      // lesson 44b: "a, b, a" → [id of a, id of b]
      const ids = [...new Set(splitNames(t).map((name) => choiceIds.get(name)).filter((id) => id !== undefined))];
      value = ids.length ? ids : undefined;
      break;
    }
    case 'date':
      value = t; // kept only if the date cell accepts it (2026-12-24 or an ISO moment): checked below
      break;
    case 'singleCollaborator':
    case 'multipleAttachments':
    case 'aiText':
      value = undefined; // can't be made from text (ours)
      break;
    default:
      value = text; // the text types (long text, phone, URL, email...) keep it exactly
  }
  // The new type's cell schema has the last word: a text over the length limit, a date like 2026-02-30...
  return value !== undefined && cellSchema(field).safeParse(value).success ? value : undefined;
}

// Lesson 44b: a text as a multiple select's option names: split on commas (ours), trimmed, blanks dropped
function splitNames(text: string) {
  return text
    .split(',')
    .map((name) => name.trim().slice(0, CHOICE_NAME_MAX))
    .filter(Boolean);
}

// A single select made from another type gets one option per different text, in row order, after the options the
// form already has (an option of that name already there is used, not made twice). The colours go round the
// picker's order like "Add option" (nextChoiceColor). At most 1000 options: the options schema's limit (ours).
// Python comparison: dict.fromkeys(texts) keeps the first of each, in order.
function addChoices(texts: string[], choices: SelectChoice[]) {
  const all = [...choices];
  const ids = new Map(choices.map((c) => [c.name, c.id]));
  for (const text of texts) {
    const name = text.trim().slice(0, CHOICE_NAME_MAX);
    if (!name || ids.has(name) || all.length >= 1000) continue;
    const choice: SelectChoice = {
      id: `sel${randomUUID().replace(/-/g, '').slice(0, 14)}`, // the same id shape as lesson 42's options
      name,
      color: nextChoiceColor(all),
    };
    all.push(choice);
    ids.set(name, choice.id);
  }
  return { choices: all, ids };
}

// Every non-empty cell of the field, converted. rows = [record id, old value] in row order.
// Answers changes = { record id: new value, or null = empty it } for the cells that change, and the field to save
// (a single select gets the options made from the old values).
export function convertCells(
  from: FieldSummary,
  to: FieldSummary,
  rows: { id: string; value: unknown }[],
): { changes: Record<string, unknown>; field: FieldSummary } {
  const texts = rows.map((row) => cellToText(from, row.value));
  let field = to;
  let ids = new Map<string, string>();
  if (to.type === 'singleSelect' || to.type === 'multipleSelects') {
    // filter with a type guard: "t is string" tells TypeScript the nulls are gone
    const present = texts.filter((t): t is string => t !== null);
    // a multiple select makes one option per comma-separated name (lesson 44b)
    const made = addChoices(to.type === 'multipleSelects' ? present.flatMap(splitNames) : present, to.options.choices);
    field = { ...to, options: { ...to.options, choices: made.choices } } as FieldSummary;
    ids = made.ids;
  }
  const changes: Record<string, unknown> = {};
  rows.forEach((row, i) => {
    const text = texts[i];
    const value = (text === null ? undefined : textToCell(field, text, ids)) ?? null;
    // JSON.stringify compares the two values by their content (text → long text often stays the same)
    if (JSON.stringify(value) !== JSON.stringify(row.value)) changes[row.id] = value;
  });
  return { changes, field };
}
