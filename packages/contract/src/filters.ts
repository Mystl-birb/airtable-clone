import { z } from 'zod';
import { isIsoDate, type FieldSummary, type FieldType } from './fields';

// Lesson 47a: a view's filter conditions (airtable.com saves them all at once with view/updateFilters; so does
// ours). Python comparison: a list of small pydantic models, joined by "and" / "or".
export const FILTER_MAX = 30; // ours
// The grid sends the conditions as JSON in the URL (?filter=...). Node accepts about 16 KB of URL: 8000 = ours.
export const FILTER_PARAM_MAX = 8000;

// Every operator any field type has. Which ones a type offers: filterOperators() below (measured lists).
export const FILTER_OPERATORS = [
  'contains', 'doesNotContain', 'is', 'isNot',
  'eq', 'neq', 'lt', 'gt', 'lte', 'gte',
  'isAnyOf', 'isNoneOf',
  'isBefore', 'isAfter', 'isOnOrBefore', 'isOnOrAfter',
  'isEmpty', 'isNotEmpty',
] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

// What a condition compares with: text, a number, ticked or not, option / user ids, a day "yyyy-mm-dd", or
// nothing yet (null = the user hasn't typed or picked anything)
const FilterValue = z.union([
  z.string().max(1000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(64)).max(50),
  z.null(),
]);
export type FilterValue = z.infer<typeof FilterValue>;

export const FilterCondition = z.object({
  id: z.string().min(1).max(64), // made by the browser: React's key for the row
  fieldId: z.string().min(1).max(64),
  operator: z.enum(FILTER_OPERATORS),
  value: FilterValue,
});
export type FilterCondition = z.infer<typeof FilterCondition>;

export const ViewFilters = z.object({
  conjunction: z.enum(['and', 'or']),
  conditions: z.array(FilterCondition).max(FILTER_MAX),
});
export type ViewFilters = z.infer<typeof ViewFilters>;
export const NO_FILTERS: ViewFilters = { conjunction: 'and', conditions: [] };

// Measured on airtable.com (text, number, single select, date, checkbox). Ours: user = the select list, multiple
// select = any of / none of / empty, attachments = empty only.
const TEXT_OPS = ['contains', 'doesNotContain', 'is', 'isNot', 'isEmpty', 'isNotEmpty'] as const;
const NUMBER_OPS = ['eq', 'neq', 'lt', 'gt', 'lte', 'gte', 'isEmpty', 'isNotEmpty'] as const;
const CHOICE_OPS = ['is', 'isNot', 'isAnyOf', 'isNoneOf', 'isEmpty', 'isNotEmpty'] as const;
const MULTI_OPS = ['isAnyOf', 'isNoneOf', 'isEmpty', 'isNotEmpty'] as const;
const DATE_OPS = ['is', 'isBefore', 'isAfter', 'isOnOrBefore', 'isOnOrAfter', 'isNot', 'isEmpty', 'isNotEmpty'] as const;
const EMPTY_OPS = ['isEmpty', 'isNotEmpty'] as const;

export function filterOperators(type: FieldType): readonly FilterOperator[] {
  switch (type) {
    case 'number':
      return NUMBER_OPS;
    case 'checkbox':
      return ['is'];
    case 'singleSelect':
    case 'singleCollaborator':
      return CHOICE_OPS;
    case 'multipleSelects':
      return MULTI_OPS;
    case 'date':
    case 'createdTime':
      return DATE_OPS;
    case 'multipleAttachments':
      return EMPTY_OPS;
    default:
      return TEXT_OPS;
  }
}

export const FILTER_OPERATOR_LABEL: Record<FilterOperator, string> = {
  contains: 'contains',
  doesNotContain: 'does not contain',
  is: 'is',
  isNot: 'is not',
  eq: '=',
  neq: '≠',
  lt: '<',
  gt: '>',
  lte: '≤',
  gte: '≥',
  isAnyOf: 'is any of',
  isNoneOf: 'is none of',
  isBefore: 'is before',
  isAfter: 'is after',
  isOnOrBefore: 'is on or before',
  isOnOrAfter: 'is on or after',
  isEmpty: 'is empty',
  isNotEmpty: 'is not empty',
};

// Which value box a condition shows (and which values fit it)
export type FilterValueKind = 'none' | 'text' | 'number' | 'checkbox' | 'choice' | 'choices' | 'user' | 'users' | 'date';

export function filterValueKind(type: FieldType, operator: FilterOperator): FilterValueKind {
  if (operator === 'isEmpty' || operator === 'isNotEmpty') return 'none';
  const many = operator === 'isAnyOf' || operator === 'isNoneOf';
  switch (type) {
    case 'number':
      return 'number';
    case 'checkbox':
      return 'checkbox';
    case 'singleSelect':
      return many ? 'choices' : 'choice';
    case 'multipleSelects':
      return 'choices';
    case 'singleCollaborator':
      return many ? 'users' : 'user';
    case 'date':
    case 'createdTime':
      return 'date';
    default:
      return 'text';
  }
}

// A new condition's value: a checkbox starts unticked (measured: "Done is unchecked"), the rest empty
export const newFilterValue = (kind: FilterValueKind): FilterValue => (kind === 'checkbox' ? false : null);

function valueFits(kind: FilterValueKind, value: FilterValue): boolean {
  switch (kind) {
    case 'none':
      return true; // ignored
    case 'checkbox':
      return typeof value === 'boolean';
    case 'number':
      return value === null || typeof value === 'number';
    case 'date':
      return value === null || (typeof value === 'string' && isIsoDate(value));
    case 'choices':
    case 'users':
      return value === null || Array.isArray(value);
    default:
      return value === null || typeof value === 'string';
  }
}

// Half-made conditions are kept (the popup shows them) but filter nothing: measured, "Filter" stays plain grey
function isComplete(kind: FilterValueKind, value: FilterValue): boolean {
  switch (kind) {
    case 'none':
    case 'checkbox':
      return true;
    case 'choices':
    case 'users':
      return Array.isArray(value) && value.length > 0;
    case 'text':
      return typeof value === 'string' && value !== '';
    default:
      return value !== null;
  }
}

type ConditionLike = Pick<FilterCondition, 'fieldId' | 'operator' | 'value'>;

// Why a condition can't be saved (null = it can): the API answers 400 with this text
export function conditionError(c: ConditionLike, field: FieldSummary | undefined): string | null {
  if (!field) return 'That field is not in this table';
  if (!filterOperators(field.type).includes(c.operator)) {
    return `"${FILTER_OPERATOR_LABEL[c.operator]}" does not work on ${field.name}`;
  }
  if (!valueFits(filterValueKind(field.type, c.operator), c.value)) return `That value does not fit ${field.name}`;
  return null;
}

// The conditions that really filter: field still there, operator + value still fit its type, value filled in.
// Used by BOTH sides: the web (the ?filter= text, tinted columns) and the API (the WHERE).
export type ActiveCondition = { field: FieldSummary; operator: FilterOperator; value: FilterValue };

export function activeConditions(
  filters: { conditions: readonly ConditionLike[] },
  fields: readonly FieldSummary[],
): ActiveCondition[] {
  const byId = new Map(fields.map((f) => [f.id, f]));
  return filters.conditions.flatMap((c) => {
    const field = byId.get(c.fieldId);
    if (!field || conditionError(c, field)) return [];
    if (!isComplete(filterValueKind(field.type, c.operator), c.value)) return [];
    return [{ field, operator: c.operator, value: c.value }];
  });
}

// The active conditions as ONE text for the records API ('' = no filter). Like sortParam, it is part of the
// TanStack Query key, so every filter has its own cached pages.
export function filterParam(filters: ViewFilters, fields: readonly FieldSummary[]): string {
  const active = activeConditions(filters, fields);
  if (active.length === 0) return '';
  return JSON.stringify({
    conjunction: active.length > 1 ? filters.conjunction : 'and', // with one condition and/or changes nothing
    conditions: active.map((a) => ({ fieldId: a.field.id, operator: a.operator, value: a.value })),
  });
}

const FilterParam = z.object({
  conjunction: z.enum(['and', 'or']),
  conditions: z.array(FilterCondition.omit({ id: true })).max(FILTER_MAX),
});

// The other way round. null = not JSON, or not conditions (the API answers 400).
// Python comparison: try: Model.model_validate_json(text) / except ValidationError: None
export function parseFilterParam(param: string) {
  try {
    const parsed = FilterParam.safeParse(JSON.parse(param));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}