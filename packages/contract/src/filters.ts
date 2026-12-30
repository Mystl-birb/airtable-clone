import { z } from 'zod';
import { isIsoDate, type FieldSummary, type FieldType } from './fields';

// Lesson 47a/47b: a view's filter = a list of conditions AND condition groups. A group is its own list with its own
// and/or, so "Status is Todo AND (Name contains a OR Price > 5)" is possible. Saved all at once, like airtable.com's
// view/updateFilters. Python comparison: a tree of small pydantic models (a model holding a list of itself).
export const FILTER_MAX = 30; // ours: conditions + groups, all levels together
export const FILTER_DEPTH_MAX = 3; // ours: the top list + 2 levels of groups
export const FILTER_DAYS_MAX = 10000; // ours: "number of days ago" up to 10000
// The grid sends the active filter as JSON in the URL (?filter=...). Node accepts about 16 KB of URL: 8000 = ours.
export const FILTER_PARAM_MAX = 8000;

export const FILTER_OPERATORS = [
  'contains', 'doesNotContain', 'is', 'isNot',
  'eq', 'neq', 'lt', 'gt', 'lte', 'gte',
  'isAnyOf', 'isNoneOf',
  'hasAnyOf', 'hasAllOf', 'isExactly', 'hasNoneOf',
  'isWithin', 'isBefore', 'isAfter', 'isOnOrBefore', 'isOnOrAfter',
  'isEmpty', 'isNotEmpty',
] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

// Lesson 47b: which day a date condition means (measured list, base30)
export const DATE_MODES = [
  'exactDate', 'today', 'tomorrow', 'yesterday', 'oneWeekAgo', 'oneWeekFromNow',
  'oneMonthAgo', 'oneMonthFromNow', 'numberOfDaysAgo', 'numberOfDaysFromNow',
] as const;
// "is within": a span of days. Names = Airtable's public API; its list wasn't captured, so the labels are ours.
export const WITHIN_MODES = [
  'pastWeek', 'pastMonth', 'pastYear', 'nextWeek', 'nextMonth', 'nextYear', 'pastNumberOfDays', 'nextNumberOfDays',
] as const;
const ALL_DATE_MODES = [...DATE_MODES, ...WITHIN_MODES] as const;
export type DateMode = (typeof DATE_MODES)[number];
export type WithinMode = (typeof WITHIN_MODES)[number];

export const DATE_MODE_LABEL: Record<DateMode | WithinMode, string> = {
  exactDate: 'exact date',
  today: 'today',
  tomorrow: 'tomorrow',
  yesterday: 'yesterday',
  oneWeekAgo: 'one week ago',
  oneWeekFromNow: 'one week from now',
  oneMonthAgo: 'one month ago',
  oneMonthFromNow: 'one month from now',
  numberOfDaysAgo: 'number of days ago',
  numberOfDaysFromNow: 'number of days from now',
  pastWeek: 'the past week',
  pastMonth: 'the past month',
  pastYear: 'the past year',
  nextWeek: 'the next week',
  nextMonth: 'the next month',
  nextYear: 'the next year',
  pastNumberOfDays: 'the past number of days',
  nextNumberOfDays: 'the next number of days',
};
const DAYS_MODES: readonly string[] = ['numberOfDaysAgo', 'numberOfDaysFromNow', 'pastNumberOfDays', 'nextNumberOfDays'];
export const modeNeedsDays = (mode: string) => DAYS_MODES.includes(mode);

// A date condition's value: the mode, plus the day (exact date) or the number of days (the "number of" modes)
const DateFilter = z.object({
  mode: z.enum(ALL_DATE_MODES),
  date: z.string().refine((v) => isIsoDate(v)).optional(),
  days: z.number().int().min(0).max(FILTER_DAYS_MAX).optional(),
});
export type DateFilter = z.infer<typeof DateFilter>;

// What a condition compares with: text, a number, ticked or not, option / user ids, a date filter, or nothing yet.
// (47a saved dates as plain "yyyy-mm-dd" strings: asDateFilter() reads those as "exact date".)
const FilterValue = z.union([
  z.string().max(1000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(64)).max(50),
  DateFilter,
  z.null(),
]);
export type FilterValue = z.infer<typeof FilterValue>;

const Conjunction = z.enum(['and', 'or']);
export type FilterConjunction = z.infer<typeof Conjunction>;

export const FilterCondition = z.object({
  id: z.string().min(1).max(64), // made by the browser: React's key for the row
  fieldId: z.string().min(1).max(64),
  operator: z.enum(FILTER_OPERATORS),
  value: FilterValue,
});
export type FilterCondition = z.infer<typeof FilterCondition>;

// A group holds nodes, and a node can be a group: the type refers to itself, so zod needs z.lazy (the schema is
// read only when used) and an explicit TypeScript type (it can't infer a type from itself).
export type FilterGroup = { id: string; type: 'group'; conjunction: FilterConjunction; conditions: FilterNode[] };
export type FilterNode = FilterCondition | FilterGroup;
export const FilterGroup: z.ZodType<FilterGroup> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(64),
    type: z.literal('group'),
    conjunction: Conjunction,
    conditions: z.array(FilterNode).max(FILTER_MAX),
  }),
);
export const FilterNode: z.ZodType<FilterNode> = z.lazy(() => z.union([FilterGroup, FilterCondition]));

// The same tree without ids, as the grid sends it (?filter=)
export type FilterParamCondition = Omit<FilterCondition, 'id'>;
export type FilterParamGroup = { type: 'group'; conjunction: FilterConjunction; conditions: FilterParamNode[] };
export type FilterParamNode = FilterParamCondition | FilterParamGroup;
const FilterParamGroup: z.ZodType<FilterParamGroup> = z.lazy(() =>
  z.object({ type: z.literal('group'), conjunction: Conjunction, conditions: z.array(FilterParamNode).max(FILTER_MAX) }),
);
const FilterParamNode: z.ZodType<FilterParamNode> = z.lazy(() =>
  z.union([FilterParamGroup, FilterCondition.omit({ id: true })]),
);

export type AnyFilterNode = FilterNode | FilterParamNode;
const groupLike = (n: AnyFilterNode): n is FilterGroup | FilterParamGroup => 'type' in n && n.type === 'group';
export const isGroup = (n: FilterNode): n is FilterGroup => groupLike(n);

// How many nodes, and how deep (1 = no groups). Python comparison: a recursive function over nested lists.
function measure(nodes: readonly FilterNode[], depth: number): { count: number; depth: number } {
  let count = 0;
  let deepest = depth;
  for (const n of nodes) {
    count += 1;
    if (isGroup(n)) {
      const inner = measure(n.conditions, depth + 1);
      count += inner.count;
      deepest = Math.max(deepest, inner.depth);
    }
  }
  return { count, depth: deepest };
}
export const filterSize = (nodes: readonly FilterNode[]) => measure(nodes, 1);

export const ViewFilters = z
  .object({ conjunction: Conjunction, conditions: z.array(FilterNode).max(FILTER_MAX) })
  .refine(
    (f) => {
      const size = filterSize(f.conditions);
      return size.count <= FILTER_MAX && size.depth <= FILTER_DEPTH_MAX;
    },
    { message: `At most ${FILTER_MAX} conditions and ${FILTER_DEPTH_MAX - 1} levels of groups` },
  );
export type ViewFilters = z.infer<typeof ViewFilters>;
export const NO_FILTERS: ViewFilters = { conjunction: 'and', conditions: [] };

// Measured on airtable.com: text, number, single select, user, multiple select, date, checkbox. Attachments = ours.
const TEXT_OPS = ['contains', 'doesNotContain', 'is', 'isNot', 'isEmpty', 'isNotEmpty'] as const;
const NUMBER_OPS = ['eq', 'neq', 'lt', 'gt', 'lte', 'gte', 'isEmpty', 'isNotEmpty'] as const;
const CHOICE_OPS = ['is', 'isNot', 'isAnyOf', 'isNoneOf', 'isEmpty', 'isNotEmpty'] as const;
const MULTI_OPS = ['hasAnyOf', 'hasAllOf', 'isExactly', 'hasNoneOf', 'isEmpty', 'isNotEmpty'] as const;
const DATE_OPS = ['is', 'isWithin', 'isBefore', 'isAfter', 'isOnOrBefore', 'isOnOrAfter', 'isNot', 'isEmpty', 'isNotEmpty'] as const;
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
  hasAnyOf: 'has any of',
  hasAllOf: 'has all of',
  isExactly: 'is exactly',
  hasNoneOf: 'has none of',
  isWithin: 'is within',
  isBefore: 'is before',
  isAfter: 'is after',
  isOnOrBefore: 'is on or before',
  isOnOrAfter: 'is on or after',
  isEmpty: 'is empty',
  isNotEmpty: 'is not empty',
};

// Which value box a condition shows (and which values fit it)
export type FilterValueKind =
  | 'none' | 'text' | 'number' | 'checkbox' | 'choice' | 'choices' | 'user' | 'users' | 'date' | 'within';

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
      return operator === 'isWithin' ? 'within' : 'date';
    default:
      return 'text';
  }
}

// A new condition's value: a checkbox unticked (measured), a date "exact date" (measured), "is within" the past
// week (ours), the rest empty
export function newFilterValue(kind: FilterValueKind): FilterValue {
  if (kind === 'checkbox') return false;
  if (kind === 'date') return { mode: 'exactDate' };
  if (kind === 'within') return { mode: 'pastWeek' };
  return null;
}

// A date condition's value as a DateFilter (a 47a "yyyy-mm-dd" string = exact date), or null
export function asDateFilter(value: FilterValue | undefined): DateFilter | null {
  if (typeof value === 'string') return isIsoDate(value) ? { mode: 'exactDate', date: value } : null;
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  return null;
}

const hasMode = (modes: readonly string[], value: FilterValue) => {
  const df = asDateFilter(value);
  return df !== null && modes.includes(df.mode);
};

function valueFits(kind: FilterValueKind, value: FilterValue): boolean {
  switch (kind) {
    case 'none':
      return true; // ignored
    case 'checkbox':
      return typeof value === 'boolean';
    case 'number':
      return value === null || typeof value === 'number';
    case 'date':
      return value === null || hasMode(DATE_MODES, value);
    case 'within':
      return value === null || hasMode(WITHIN_MODES, value);
    case 'choices':
    case 'users':
      return value === null || Array.isArray(value);
    default:
      return value === null || typeof value === 'string';
  }
}

// Half-made conditions are kept (the popup shows them) but filter nothing (measured: "Filter" stays plain grey)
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
    case 'date':
    case 'within': {
      const df = asDateFilter(value);
      if (!df) return false;
      if (df.mode === 'exactDate') return df.date !== undefined;
      return !modeNeedsDays(df.mode) || df.days !== undefined;
    }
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

// Every condition of the tree changed by fn (null = left out); groups stay, even when they end up empty
export function mapFilterConditions(
  nodes: readonly FilterNode[],
  fn: (c: FilterCondition) => FilterCondition | null,
): FilterNode[] {
  return nodes.flatMap((n): FilterNode[] => {
    if (isGroup(n)) return [{ ...n, conditions: mapFilterConditions(n.conditions, fn) }];
    const next = fn(n);
    return next ? [next] : [];
  });
}

// 47a gave multiple select "is any of / is none of"; airtable.com calls them "has any of / has none of"
const OLD_MULTI_OPS: Partial<Record<FilterOperator, FilterOperator>> = { isAnyOf: 'hasAnyOf', isNoneOf: 'hasNoneOf' };

// A saved filter as the popup gets it: old operators renamed, conditions that no longer fit their field (deleted,
// or its type changed) left out. They stay in the jsonb until the next save.
export function cleanFilters(filters: ViewFilters, fields: readonly FieldSummary[]): ViewFilters {
  const byId = new Map(fields.map((f) => [f.id, f]));
  return {
    conjunction: filters.conjunction,
    conditions: mapFilterConditions(filters.conditions, (c) => {
      const field = byId.get(c.fieldId);
      const renamed = field?.type === 'multipleSelects' ? OLD_MULTI_OPS[c.operator] : undefined;
      const next = renamed ? { ...c, operator: renamed } : c;
      return conditionError(next, field) ? null : next;
    }),
  };
}

// Why a whole tree can't be saved (null = it can): a repeated id, or a condition that doesn't fit its field
export function filterTreeError(filters: ViewFilters, fields: readonly FieldSummary[]): string | null {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const ids = new Set<string>();
  const walk = (nodes: readonly FilterNode[]): string | null => {
    for (const n of nodes) {
      if (ids.has(n.id)) return 'Two conditions have the same id';
      ids.add(n.id);
      const error = isGroup(n) ? walk(n.conditions) : conditionError(n, byId.get(n.fieldId));
      if (error) return error;
    }
    return null;
  };
  return walk(filters.conditions);
}

// The part of the tree that really filters: conditions whose field is there, that fit it and are filled in;
// groups left with nothing are dropped. Used by BOTH sides: the web (the ?filter= text, tinted columns) and the API.
export type ActiveCondition = { field: FieldSummary; operator: FilterOperator; value: FilterValue };
export type ActiveGroup = { conjunction: FilterConjunction; items: ActiveNode[] };
export type ActiveNode = ActiveCondition | ActiveGroup;
export const isActiveGroup = (n: ActiveNode): n is ActiveGroup => 'items' in n;

export function activeFilter(
  filters: { conjunction: FilterConjunction; conditions: readonly AnyFilterNode[] },
  fields: readonly FieldSummary[],
): ActiveGroup {
  const byId = new Map(fields.map((f) => [f.id, f]));
  const prune = (conjunction: FilterConjunction, nodes: readonly AnyFilterNode[]): ActiveGroup => ({
    conjunction,
    items: nodes.flatMap((n): ActiveNode[] => {
      if (groupLike(n)) {
        const group = prune(n.conjunction, n.conditions);
        return group.items.length > 0 ? [group] : []; // an empty group filters nothing
      }
      const field = byId.get(n.fieldId);
      if (!field || conditionError(n, field)) return [];
      if (!isComplete(filterValueKind(field.type, n.operator), n.value)) return [];
      return [{ field, operator: n.operator, value: n.value }];
    }),
  });
  return prune(filters.conjunction, filters.conditions);
}

function activeLeaves(group: ActiveGroup): ActiveCondition[] {
  return group.items.flatMap((i) => (isActiveGroup(i) ? activeLeaves(i) : [i]));
}

// The fields that really filter (tinted green, named on the toolbar button)
export function filteredFieldIds(filters: ViewFilters, fields: readonly FieldSummary[]): ReadonlySet<string> {
  return new Set(activeLeaves(activeFilter(filters, fields)).map((c) => c.field.id));
}

function toParam(group: ActiveGroup): FilterParamNode[] {
  return group.items.map(
    (i): FilterParamNode =>
      isActiveGroup(i)
        ? { type: 'group', conjunction: i.conjunction, conditions: toParam(i) }
        : { fieldId: i.field.id, operator: i.operator, value: i.value },
  );
}

// The active part as ONE text for the records API ('' = no filter). It is part of the TanStack Query key, so every
// filter has its own cached pages. A relative date ("today", "the past week") depends on the day, so then the
// browser's own day goes in too (the server can't know the user's time zone; lesson 43 did the same).
export function filterParam(filters: ViewFilters, fields: readonly FieldSummary[], today: string): string {
  const active = activeFilter(filters, fields);
  if (active.items.length === 0) return '';
  const relative = activeLeaves(active).some((c) => {
    const kind = filterValueKind(c.field.type, c.operator);
    const df = kind === 'date' || kind === 'within' ? asDateFilter(c.value) : null;
    return df !== null && df.mode !== 'exactDate';
  });
  return JSON.stringify({ conjunction: active.conjunction, conditions: toParam(active), ...(relative ? { today } : {}) });
}

const FilterParam = z.object({
  conjunction: Conjunction,
  conditions: z.array(FilterParamNode).max(FILTER_MAX),
  today: z.string().refine((v) => isIsoDate(v)).optional(),
});
export type FilterParam = z.infer<typeof FilterParam>;

// The other way round. null = not JSON, or not a filter (the API answers 400).
// Python comparison: try: Model.model_validate_json(text) / except ValidationError: None
export function parseFilterParam(param: string): FilterParam | null {
  try {
    const parsed = FilterParam.safeParse(JSON.parse(param));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Day maths on "yyyy-mm-dd" texts, in UTC so no time zone can shift them. Months clamp to the month's last day
// (Jan 31 minus... plus one month = Feb 28: ours).
function shiftDay(day: string, days: number, months = 0): string {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay) + days);
  return first.toISOString().slice(0, 10);
}

// The one day a date mode means (null = not filled in)
export function filterDay(df: DateFilter, today: string): string | null {
  const n = df.days ?? 0;
  switch (df.mode) {
    case 'exactDate':
      return df.date ?? null;
    case 'today':
      return today;
    case 'tomorrow':
      return shiftDay(today, 1);
    case 'yesterday':
      return shiftDay(today, -1);
    case 'oneWeekAgo':
      return shiftDay(today, -7);
    case 'oneWeekFromNow':
      return shiftDay(today, 7);
    case 'oneMonthAgo':
      return shiftDay(today, 0, -1);
    case 'oneMonthFromNow':
      return shiftDay(today, 0, 1);
    case 'numberOfDaysAgo':
      return shiftDay(today, -n);
    case 'numberOfDaysFromNow':
      return shiftDay(today, n);
    default:
      return null;
  }
}

// The first and last day (both included) an "is within" mode means. Ours: today belongs to both "past" and "next".
export function filterSpan(df: DateFilter, today: string): [string, string] | null {
  const n = df.days ?? 0;
  switch (df.mode) {
    case 'pastWeek':
      return [shiftDay(today, -7), today];
    case 'pastMonth':
      return [shiftDay(today, 0, -1), today];
    case 'pastYear':
      return [shiftDay(today, 0, -12), today];
    case 'nextWeek':
      return [today, shiftDay(today, 7)];
    case 'nextMonth':
      return [today, shiftDay(today, 0, 1)];
    case 'nextYear':
      return [today, shiftDay(today, 0, 12)];
    case 'pastNumberOfDays':
      return [shiftDay(today, -n), today];
    case 'nextNumberOfDays':
      return [today, shiftDay(today, n)];
    default:
      return null;
  }
}