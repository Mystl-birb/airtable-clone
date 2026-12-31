import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { CHOICE_NAME_MAX, FIELD_TYPES, FieldSummary, isIsoDate, type FieldType } from './fields';
import { FILTER_PARAM_MAX, ViewFilters } from './filters';
// Field types, their options and cell values (lesson 27) live in fields.ts; everything there is public too.
export * from './fields';
export * from './filters'; // lesson 47a

const c = initContract();

// The user as the API sends it back: never the password hash.
const AuthUser = z.object({ id: z.string(), email: z.string(), name: z.string() });
const Message = z.object({ message: z.string() });

// Airtable's 10 base colours (its "Dusty" set). The web app turns each into a CSS class (.base-color--redDusty).
export const BASE_COLORS = [
  'blueDusty', 'cyanDusty', 'tealDusty', 'greenDusty', 'yellowDusty',
  'orangeDusty', 'redDusty', 'pinkDusty', 'purpleDusty', 'grayDusty',
] as const;
export type BaseColor = (typeof BASE_COLORS)[number];


// One base as the Home page needs it. Dates travel as ISO strings (JSON has no Date type).
// starredAt: when the logged-in user starred it, or null = not starred (the sidebar sorts by it).
const BaseSummary = z.object({
  id: z.string(),
  name: z.string(),
  color: z.enum(BASE_COLORS),
  lastOpenedAt: z.string(),
  starredAt: z.string().nullable(),
  workspace: z.object({ id: z.string(), name: z.string() }),
});
export type BaseSummary = z.infer<typeof BaseSummary>;

// One base in the Trash dialog: just what the list shows ("You deleted a base: {name}", "17 seconds ago").
const TrashedBase = z.object({ id: z.string(), name: z.string(), deletedAt: z.string() });
export type TrashedBase = z.infer<typeof TrashedBase>;

// ---- Lesson 26: tables, fields, records (field schemas: fields.ts) ----

// A table as a tab needs it (lesson 29): id + name, in tab order.
const TableSummary = z.object({ id: z.string(), name: z.string() });
export type TableSummary = z.infer<typeof TableSummary>;

// Lesson 30b: one view as the view sidebar needs it (id + name, in sidebar order).
// Lesson 51 (List view): its type. Grid and List work; Calendar, Gallery, Kanban... stay decorative.
export const VIEW_TYPES = ['grid', 'list'] as const;
export type ViewType = (typeof VIEW_TYPES)[number];
const ViewSummary = z.object({ id: z.string(), name: z.string(), type: z.enum(VIEW_TYPES) });
export type ViewSummary = z.infer<typeof ViewSummary>;

// A tab + its views: what the base page needs to draw the tab bar AND the view sidebar of any table
const TableWithViews = TableSummary.extend({ views: z.array(ViewSummary) });
export type TableWithViews = z.infer<typeof TableWithViews>;

// Lesson 37: column widths in px. 180 = airtable.com's default; 61 = the narrowest it let a column get (measured);
// 2000 = our own upper limit. A view stores only the widths that were changed: { fieldId: width }.
export const DEFAULT_COLUMN_WIDTH = 180;
export const MIN_COLUMN_WIDTH = 61;
export const MAX_COLUMN_WIDTH = 2000;
const ColumnWidths = z.record(z.string(), z.number().int());
// The grid's header row height (one for the whole row, saved per view). 32 = airtable.com's default and the lowest
// (measured in lesson 32); 160 = our own upper limit (airtable.com's not measured).
export const DEFAULT_HEADER_HEIGHT = 32;
export const MIN_HEADER_HEIGHT = 32;
export const MAX_HEADER_HEIGHT = 160;
export type ColumnWidths = z.infer<typeof ColumnWidths>;

// Lesson 46c: frozenColumns = how many of the shown columns stay put when the grid scrolls sideways (Name always
// counts, so 1 = only Name). FROZEN_MAX = ours.
export const FROZEN_MAX = 20;
export const ViewColumns = z.object({
  hiddenFieldIds: z.array(z.string()),
  fieldOrder: z.array(z.string()),
  frozenColumns: z.number().int(),
});
export type ViewColumns = z.infer<typeof ViewColumns>;

// Lesson 45: the order the grid and the Hide fields list show a view's fields in: the primary field, then the
// view's fieldOrder, then any field missing from it (added after the last move) in the table's order. Ids of
// deleted fields in fieldOrder are skipped. Shared by the API and the web.
export function orderFields<F extends { id: string; isPrimary: boolean }>(fields: F[], fieldOrder: string[]): F[] {
  const rank = new Map(fieldOrder.map((id, i) => [id, i]));
  const primary = fields.filter((f) => f.isPrimary);
  const rest = fields.filter((f) => !f.isPrimary);
  const listed = rest.filter((f) => rank.has(f.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  return [...primary, ...listed, ...rest.filter((f) => !rank.has(f.id))];
}

// Lesson 46: a view's sorts, in order: the first one decides, the next ones break its ties (then the row's
// position). SORT_MAX = ours. Python comparison: list[tuple[field_id, 'asc' | 'desc']].
export const SORT_MAX = 10;
export const SortSpec = z.object({ fieldId: z.string().min(1).max(64), direction: z.enum(['asc', 'desc']) });
export type SortSpec = z.infer<typeof SortSpec>;
export const ViewSorts = z.array(SortSpec).max(SORT_MAX);
// Lesson 46b: what a view's sort settings are: the sorts + "Automatically sort records" (the switch in the Sort
// popup's footer). autoSort false = the rows keep their own order until "Sort" is pressed.
export const ViewSortState = z.object({ sorts: ViewSorts, autoSort: z.boolean() });
export type ViewSortState = z.infer<typeof ViewSortState>;

// Lesson 48: a view's group levels, outermost first. Same shape as a sort (a field + a direction): grouping IS sorting
// by those fields first (the rows of one group come together), with a header over each run of equal values.
// GROUP_MAX = airtable.com's limit is not measured (ours: 3, enough for 2 seen in the capture).
export const GROUP_MAX = 3;
export const ViewGroups = z.array(SortSpec).max(GROUP_MAX);
export type GroupSpec = SortSpec;
// One innermost group of the grid: its value on each level (as stored in the cells, null = empty), how many rows it
// has, and the sum of each number field over them (null = no numbers). In the grid's row order.
// GROUP_ROWS_MAX (ours): past that many groups the list is cut (truncated) and the rest of the rows have no header.
export const GROUP_ROWS_MAX = 2000;
export const GroupRow = z.object({
  values: z.array(z.unknown()),
  count: z.number().int(),
  sums: z.record(z.string(), z.number().nullable()),
});
export type GroupRow = z.infer<typeof GroupRow>;
export const GroupList = z.object({ groups: z.array(GroupRow), truncated: z.boolean() });
export type GroupList = z.infer<typeof GroupList>;
// Lesson 49: Find in view. The rows that contain the text, by their row number in the VIEW's order (its sort, group
// and filter, like the pages), and which of their fields matched. SEARCH_ROWS_MAX (ours): past that many rows the
// list is cut (truncated) and the find bar says "1 of 5000+".
export const SEARCH_ROWS_MAX = 5000;
export const SearchResult = z.object({
  rows: z.array(z.object({ index: z.number().int(), fieldIds: z.array(z.string()) })),
  truncated: z.boolean(),
});
export type SearchResult = z.infer<typeof SearchResult>;

// The sorts as ONE text for the records API: "fldA:asc,fldB:desc" ('' = no sort). It goes into the URL
// (?sort=...), so it is also part of the TanStack Query key: another sort = other pages in the cache.
export function sortParam(sorts: SortSpec[]): string {
  return sorts.map((s) => `${s.fieldId}:${s.direction}`).join(',');
}

// The other way round, forgiving: a broken or repeated part is skipped instead of failing the whole request.
// Python comparison: [tuple(p.split(':')) for p in param.split(',')] with a check on each.
export function parseSortParam(param: string | undefined): SortSpec[] {
  const sorts: SortSpec[] = [];
  // lesson 48: the grid sends its group levels first, then the sorts
  for (const part of (param ?? '').split(',').slice(0, SORT_MAX + GROUP_MAX)) {
    const [fieldId, direction] = part.split(':');
    const parsed = SortSpec.safeParse({ fieldId, direction });
    if (parsed.success && !sorts.some((s) => s.fieldId === parsed.data.fieldId)) sorts.push(parsed.data);
  }
  return sorts;
}

// A view name: trimmed, 1–255 like table names (255 = our own limit)
const ViewName = z.string().trim().min(1, 'Enter a name').max(255, 'That name is too long');

// One row. cells = { [fieldId]: value }, cleaned by the API with cleanCells (fields.ts): every value matches its
// field's type, and a missing key = an empty cell.
const RecordRow = z.object({
  id: z.string(),
  cells: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type RecordRow = z.infer<typeof RecordRow>;
// Lesson 33: records come in pages, never all at once (a table can hold 100k+ rows). A page = `limit` rows
// starting at row `offset` (0 = the first row), plus `total`, the table's row count, so the grid can size its
// scrollbar for every row before most of them are loaded. 500 per page at most (our own limit).
export const RECORD_PAGE_MAX = 500;
const RecordPage = z.object({ total: z.number().int(), offset: z.number().int(), records: z.array(RecordRow) });
export type RecordPage = z.infer<typeof RecordPage>;

// The test-data generator (lesson 33, ours: airtable.com has no such button): how many fake rows to add at once
export const GENERATE_MAX = 100_000;

// ---- Lesson 33c: CSV import ("+ Add or import" → CSV file) ----
// Our own limits (airtable.com's are not visible): the file size, data rows (the tutor's 100k) and columns.
export const IMPORT_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
export const IMPORT_MAX_ROWS = 100_000;
export const IMPORT_MAX_COLUMNS = 200;
// The field types a CSV column can be imported as. The API guesses one (like airtable.com: true/false → checkbox,
// numbers → number, 2026-01-05 → date, anything else → long text); the preview's type menu (lesson 33c-3) can pick
// any other one the column's values fit. satisfies = each one must be a real FieldType.
export const IMPORT_FIELD_TYPES = [
  'singleLineText', 'multilineText', 'checkbox', 'date', 'number', 'phoneNumber', 'url', 'email',
] as const satisfies readonly FieldType[];
export type ImportFieldType = (typeof IMPORT_FIELD_TYPES)[number];
const ImportType = z.enum(IMPORT_FIELD_TYPES);

// What POST /api/imports answers after the upload: the file's columns, how many data rows it has, and its first
// rows as text (the preview grid). id = the upload, used by imports.createTable. Each column comes in TWO versions,
// for "Use first row as headers" on and off (Other settings, lesson 33c-3): with it off, the header line is one
// more data row, which can change what the column's values fit. allowed = every type ALL its values fit (checked
// over the whole file, not just the preview rows); type = the API's guess among them.
// Exported as a VALUE too: the web app checks the upload's answer with it (the upload is not a ts-rest call).
export const ImportPreview = z.object({
  id: z.string(),
  fileName: z.string(),
  rowCount: z.number().int(),
  columns: z.array(
    z.object({
      name: z.string(), // from the header line (trimmed, "Field 3" when blank, " 2" when repeated)
      header: z.string(), // the header line's own text for this column (a data cell when headers are off)
      type: ImportType,
      allowed: z.array(ImportType),
      headerlessType: ImportType,
      headerlessAllowed: z.array(ImportType),
    }),
  ),
  rows: z.array(z.array(z.string())),
});
export type ImportPreview = z.infer<typeof ImportPreview>;

// The base page (lesson 28): the base itself + its tables for the tab bar, each with its views (lesson 30b).
const BaseDetail = BaseSummary.extend({ tables: z.array(TableWithViews) });
export type BaseDetail = z.infer<typeof BaseDetail>;

// One table with its columns in order (the grid's header row).
const TableDetail = TableSummary.extend({ baseId: z.string(), fields: z.array(FieldSummary) });
export type TableDetail = z.infer<typeof TableDetail>;

// Lesson 40: the field types the + popup (Add field) can create: the ones in airtable.com's "Standard fields" list
// that we have a FieldType for. aiText is left out: only the new-base template makes one.
export const CREATABLE_FIELD_TYPES = [
  'singleLineText', 'multilineText', 'multipleAttachments', 'checkbox', 'singleSelect', 'singleCollaborator', 'date',
  'phoneNumber', 'email', 'url', 'number', 'createdTime', 'multipleSelects',
] as const satisfies readonly FieldType[];
export type CreatableFieldType = (typeof CREATABLE_FIELD_TYPES)[number];
export const FIELD_NAME_MAX = 255; // ours: airtable.com's limit is not visible

// Lesson 44b: a person a User cell can hold. Our bases have no sharing yet (lesson 52), so a base's users = the
// workspace owner only. Python comparison: a small pydantic model.
const Collaborator = z.object({ id: z.string(), name: z.string(), email: z.string() });
export type Collaborator = z.infer<typeof Collaborator>;
// The user asked (2026-12-29) for one fixed test user, always FIRST in every base's user list. It isn't a row of
// the User table (no account, can't log in): just a person User cells can hold. When accounts are shared (lesson
// 52) the real users come after it.
export const TEST_COLLABORATOR: Collaborator = { id: 'test-user', name: 'test', email: 'test@gmail.com' };

// Lesson 44: a deleted field as deleteField answers it and restoreField takes it back: the field + its column place
const DeletedField = z.object({ field: FieldSummary, position: z.number().int().min(0) });
export type DeletedField = z.infer<typeof DeletedField>;

// Every API route lives here: the API implements it, the web app calls it, both type-checked.
// Paths have no /api: NestJS adds that (setGlobalPrefix) and the web client uses baseUrl '/api'.
export const contract = c.router({
  health: {
    check: {
      method: 'GET',
      path: '/health',
      responses: {
        200: z.object({ ok: z.boolean(), users: z.number() }),
      },
      summary: 'Is the API up and can it reach the database?',
    },
  },
  auth: {
    // Step 1 of /login: does this email have an account? (airtable.com: POST /auth/getLoginTypeForEmail)
    // No account → the page sends you to sign-up, like airtable.com does.
    loginLookup: {
      method: 'POST',
      path: '/auth/login-lookup',
      body: z.object({ email: z.string().trim().toLowerCase().email() }),
      responses: {
        200: z.object({ hasAccount: z.boolean() }),
      },
      summary: 'Login step 1: is there an account for this email?',
    },
    // Step 2 of /login: email + password → session cookie.
    login: {
      method: 'POST',
      path: '/auth/login',
      body: z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address'),
        password: z.string().min(1, 'Enter your password').max(3000, 'Your password is too long'),
      }),
      responses: {
        200: AuthUser,
        401: Message, // wrong email or password (one message for both, on purpose)
      },
      summary: 'Log in with email + password (sets the session cookie)',
    },
    // Create an account with a password and log in (sets the session cookie).
    // The web form checks the same schema before sending, so the messages below are what the user sees.
    // The 8-character minimum is our own rule: airtable.com's server rules can't be seen without making an account.
    signup: {
      method: 'POST',
      path: '/auth/signup',
      body: z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address'),
        name: z.string().trim().min(1, 'Enter your full name').max(200, 'Your name is too long'),
        password: z
          .string()
          .min(8, 'Use at least 8 characters for your password')
          .max(3000, 'Your password is too long'), // 3000 = airtable.com's maxlength
      }),
      responses: {
        201: AuthUser,
        409: Message, // email already taken
      },
      summary: 'Sign up with email + password (sets the session cookie)',
    },
    // Local development only: log in as any email, no password (the user is created on first use).
    // The API answers 404 unless DEV_LOGIN=true is in apps/api/.env, so it can never work on Railway.
    devLogin: {
      method: 'POST',
      path: '/auth/dev-login',
      body: z.object({ email: z.string().trim().toLowerCase().email() }),
      responses: {
        200: AuthUser,
        403: Message, // production: the email belongs to a password / Google account
        404: Message,
      },
      summary: 'Dev login: start a session for any email (sets the session cookie)',
    },
    // Who is logged in? Reads the session cookie. The web app's server calls this before showing Home.
    me: {
      method: 'GET',
      path: '/auth/me',
      responses: {
        200: AuthUser.extend({ avatarUrl: z.string().nullable() }), // Google users have a picture
        401: Message, // no cookie, unknown token or expired session
      },
      summary: 'The logged-in user (from the session cookie)',
    },
    // Log out: delete this session and clear the cookie (the account menu's "Log out", lesson 19).
    logout: {
      method: 'POST',
      path: '/auth/logout',
      body: z.object({}),
      responses: {
        200: Message,
      },
      summary: 'Log out (deletes the session, clears the cookie)',
    },
    // Lesson 19b: the account page's Overview. airtable.com keeps a first and a last name; we keep one `name`
    // ("first last") and the form splits it at the first space.
    updateName: {
      method: 'PATCH',
      path: '/auth/me/name',
      body: z.object({
        firstName: z.string().trim().min(1, 'Enter your first name').max(100, 'Your first name is too long'),
        lastName: z.string().trim().max(100, 'Your last name is too long'),
      }),
      responses: { 200: AuthUser, 401: Message },
      summary: 'Change your name (account page)',
    },
    updateEmail: {
      method: 'PATCH',
      path: '/auth/me/email',
      body: z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      }),
      responses: { 200: AuthUser, 401: Message, 409: Message },
      summary: 'Change your email (no verification)',
    },
    // Needs the current password, unless the account has none yet (Google / dev login users: this sets one)
    updatePassword: {
      method: 'PATCH',
      path: '/auth/me/password',
      body: z.object({
        newPassword: z
          .string()
          .min(8, 'Use at least 8 characters for your password')
          .max(3000, 'Your password is too long'),
        password: z.string().max(3000, 'Your password is too long'),
      }),
      responses: { 200: Message, 400: Message, 401: Message },
      summary: 'Change (or set) your password; your other browsers are logged out',
    },
  },
  bases: {
    // Home page: every base in the logged-in user's workspaces, most recently opened first.
    list: {
      method: 'GET',
      path: '/bases',
      responses: {
        200: z.array(BaseSummary),
        401: Message,
      },
      summary: "The logged-in user's bases (Home page)",
    },
    // "Build an app on your own": a new empty base called "Untitled Base" (airtable.com's default name),
    // in the user's first workspace. Same path as list, different method: REST style.
    create: {
      method: 'POST',
      path: '/bases',
      body: z.object({}),
      responses: {
        201: BaseSummary,
        401: Message,
      },
      summary: 'Create a new empty base',
    },
    // ⋯ menu → Rename. PATCH = change part of one thing; :id in the path says which base.
    // 255 is our own limit (airtable.com's is not visible).
    rename: {
      method: 'PATCH',
      path: '/bases/:id',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        name: z.string().trim().min(1, 'Enter a name').max(255, 'That name is too long'),
      }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, or it belongs to someone else (same answer on purpose)
      },
      summary: 'Rename a base',
    },
       // ☆ on a card / row. PUT = "make it so": sending { starred: true } twice still means one star.
    star: {
      method: 'PUT',
      path: '/bases/:id/star',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ starred: z.boolean() }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message,
      },
      summary: 'Star or unstar a base (for the logged-in user)',
    },
    // Account menu → Trash: the user's deleted bases, most recently deleted first.
    // /bases/trash and GET /bases/:id (lesson 26) look alike: the API must register trash and search BEFORE get,
    // or Express would read "trash" as an :id (see the note on get in bases.controller.ts).
    trash: {
      method: 'GET',
      path: '/bases/trash',
      responses: {
        200: z.array(TrashedBase),
        401: Message,
      },
      summary: "The logged-in user's deleted bases (Trash)",
    },

    // Top-bar search (lesson 25): the user's bases whose name has words starting with what was typed,
    // best match first. GET with a query string: /bases/search?q=untit. Like /bases/trash, no clash with /bases/:id.
    search: {
      method: 'GET',
      path: '/bases/search',
      query: z.object({
        q: z.string().trim().min(1).max(200), // 200 = our own limit: nobody types a longer search
      }),
      responses: {
        200: z.array(BaseSummary),
        401: Message,
      },
      summary: "Full-text search over the logged-in user's base names",
    },
    // ⋯ menu → Delete. A "soft" delete: the row stays, deletedAt is set, and the base leaves Home.
    // The toast's UNDO (and the Trash in lesson 24b) bring it back with restore. DELETE needs no body.
    remove: {
      method: 'DELETE',
      path: '/bases/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, someone else's, or already in the trash
      },
      summary: 'Move a base to the trash',
    },
    // Take a base out of the trash. POST because it is an action ("restore"), not a resource being replaced.
    restore: {
      method: 'POST',
      path: '/bases/:id/restore',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, someone else's, or not in the trash
      },
      summary: 'Restore a base from the trash',
    },
    // Opening the base page (lesson 28) sets lastOpenedAt to now: Home then says "Opened just now" and sorts it
    // first. POST because it is an action with a side effect (a GET must never change data).
    open: {
      method: 'POST',
      path: '/bases/:id/open',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message,
      },
      summary: 'Mark a base as opened just now',
    },
    // The base page (lesson 28): one base + its tables. 404 if it is someone else's or in the trash.
    get: {
      method: 'GET',
      path: '/bases/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: BaseDetail,
        401: Message,
        404: Message,
      },
      summary: 'One base with its tables',
    },
  },
    tables: {
    // One table + its fields (columns), in column order
    get: {
      method: 'GET',
      path: '/tables/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: TableDetail,
        401: Message,
        404: Message,
      },
      summary: 'One table with its fields',
    },
    // Lesson 40: the + at the end of the header row → a new field (column) after the last one.
    // An empty name is allowed ("Field name (optional)" on airtable.com): the API picks one.
    addField: {
      method: 'POST',
      path: '/tables/:id/fields',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        name: z.string().trim().max(FIELD_NAME_MAX).default(''),
        type: z.enum(CREATABLE_FIELD_TYPES),
        // Lesson 41: the form's settings (a number's decimals, a default value...). Any object here: the API checks
        // it against the chosen type's options schema (fieldOptionsSchemas), which zod can't pick before it knows the type.
        options: z.record(z.string(), z.unknown()).default({}),
      }),
      responses: {
        201: FieldSummary,
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Add a field to a table',
    },
    // ---- Lesson 44: edit / delete a field (a header's menu) ----
    // Edit field → Save: the whole form, like addField (name, type, options). A NEW type converts the cells that can
    // be converted (the text "12" → the number 12, a text → the option of that name...) and empties the others.
    // type accepts every FieldType so an AI field can be renamed while it stays AI; changing TO a type is only
    // allowed for the creatable ones (the API checks). An empty name keeps the old one (ours).
    updateField: {
      method: 'PATCH',
      path: '/fields/:id',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        name: z.string().trim().max(FIELD_NAME_MAX).default(''),
        type: z.enum(FIELD_TYPES),
        options: z.record(z.string(), z.unknown()).default({}),
      }),
      responses: {
        200: FieldSummary,
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Change a field (name, type, options)',
    },
    // Delete field (no confirmation on airtable.com, a "Field moved to trash" toast with undo). Only the Field row
    // goes: the cells stay in each record's jsonb under the field's id, hidden by cleanCells. Answers the field and
    // its position, everything restoreField needs to bring it back. The primary field can't be deleted (400).
    deleteField: {
      method: 'POST',
      path: '/fields/:id/delete',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: {
        200: DeletedField,
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Delete a field',
    },
    // The toast's undo (or Ctrl-Z): the deleted field made again with the SAME id, so its cells (still in the jsonb)
    // show again. 400 if a field with that id or name exists now.
    restoreField: {
      method: 'POST',
      path: '/tables/:id/fields/restore',
      pathParams: z.object({ id: z.string() }),
      body: DeletedField,
      responses: {
        201: FieldSummary,
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Bring a deleted field back',
    },
    // Its records (rows), in row order. All of them for now; lesson 33 (virtualization) loads them in pages.
    // One page of its records, in row order (lesson 33). Query values arrive as text (?offset=200&limit=100), so
    // z.coerce turns them into numbers first; a missing one gets its default.
    records: {
      method: 'GET',
      path: '/tables/:id/records',
      pathParams: z.object({ id: z.string() }),
      query: z.object({
        offset: z.coerce.number().int().min(0).default(0),
        limit: z.coerce.number().int().min(1).max(RECORD_PAGE_MAX).default(100),
        sort: z.string().max(1000).optional(), // lesson 46: sortParam(...) of the view's sorts
        filter: z.string().max(FILTER_PARAM_MAX).optional(), // lesson 47a: filterParam(...) of the view's filters
      }),
      responses: {
        200: RecordPage,
        400: Message,
        401: Message,
        404: Message,
      },
      summary: "One page of a table's records",
    },
    // Lesson 48: the groups of a grouped view, for the group headers: groups = sortParam(...) of the view's group
    // levels, filter = the view's filter (the same rows the pages show).
    groups: {
      method: 'GET',
      path: '/tables/:id/groups',
      pathParams: z.object({ id: z.string() }),
      query: z.object({
        groups: z.string().min(1).max(300),
        filter: z.string().max(FILTER_PARAM_MAX).optional(),
      }),
      responses: { 200: GroupList, 400: Message, 401: Message, 404: Message },
      summary: "A grouped view's groups: values, row counts and number sums",
    },
    // Lesson 49: Find in view. q is matched case-insensitively inside every searchable cell of the view's rows
    search: {
      method: 'GET',
      path: '/tables/:id/search',
      pathParams: z.object({ id: z.string() }),
      query: z.object({
        q: z.string().trim().min(1).max(200),
        sort: z.string().max(1000).optional(), // the same sort param as the pages (groups first)
        filter: z.string().max(FILTER_PARAM_MAX).optional(),
      }),
      responses: { 200: SearchResult, 400: Message, 401: Message, 404: Message },
      summary: 'Find in view: the rows (by row number) and the fields that contain the text',
    },
    // Lesson 33 (ours): add `count` fake rows at the end of the table in ONE SQL statement (the tutor's 100k test)
    generate: {
      method: 'POST',
      path: '/tables/:id/records/generate',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ count: z.number().int().min(1).max(GENERATE_MAX) }),
      responses: {
        201: z.object({ added: z.number().int() }),
        401: Message,
        404: Message,
      },
      summary: 'Add fake test rows',
    },
    // Lesson 34: the "+" row under the last record, or the + of the Add pill: one empty record at the end of the
    // table. Answers the record and the table's new row count: the new record is the last row (index total - 1).
    // Lesson 43: today = the browser's own date (yyyy-mm-dd), for date fields that default to the current date.
    addRecord: {
      method: 'POST',
      path: '/tables/:id/records',
      pathParams: z.object({ id: z.string() }),
      // Lesson 47c: the view's sort + filter come along, so the answer can say where the new row is IN THE VIEW:
      // total = the rows the view shows now, index = the new row's place among them (null = the filter hides it;
      // the grid then shows it as a "Row filtered" row while it stays selected).
      body: z.object({
        today: z.string().refine(isIsoDate, 'Use a date like 2026-12-24').optional(),
        sort: z.string().max(1000).optional(),
        filter: z.string().max(FILTER_PARAM_MAX).optional(),
        // Lesson 48: a group's "+" row: the new row starts with that group's values (each checked against its field;
        // one that doesn't fit is left out), so it lands in the group it was added to
        cells: z.record(z.string(), z.unknown()).optional(),
        // The record menu's Insert record above / below and Duplicate record: the new row goes right next to
        // recordId (the rows after it move down one). duplicate = it starts as a copy of that record's cells, the
        // primary text + " copy" (always below it).
        near: z
          .object({ recordId: z.string(), side: z.enum(['above', 'below']), duplicate: z.boolean().optional() })
          .optional(),
      }),
      responses: {
        201: z.object({ record: RecordRow, total: z.number().int(), index: z.number().int().nullable() }),
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Add an empty record at the end of a table (or next to a record, or a copy of one)',
    },
    // Lesson 35: one cell typed into (or a checkbox ticked) in the grid. value null = the cell is emptied; anything
    // else must fit the field's type (cellSchema in fields.ts) or the answer is 400 with the reason. Answers the
    // whole record as the API stores it, so the grid can replace its optimistic copy.
    updateCell: {
      method: 'PATCH',
      path: '/records/:id',
      pathParams: z.object({ id: z.string() }),
      // Lesson 47c: filter (+ sort) = the view the edit was made in. visible = the record still matches its filter
      // (always true without one). locate: true also asks for its place in the view (index), used when a "Row
      // filtered" row matches again and must go back to its spot; otherwise index is null (it costs a numbering of
      // the whole view, so only on request).
      body: z.object({
        fieldId: z.string(),
        value: z.unknown(),
        sort: z.string().max(1000).optional(),
        filter: z.string().max(FILTER_PARAM_MAX).optional(),
        locate: z.boolean().optional(),
      }),
      responses: {
        200: z.object({ record: RecordRow, visible: z.boolean(), index: z.number().int().nullable() }),
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Change one cell of a record',
    },

    // Lesson 42: a select cell's "Add option: X" (airtable.com: createChoiceAndUpdateCellInRow). One request makes the
    // option AND puts it in the cell, so the cell never points at an option that failed to save. Answers both: the
    // field (with its new option) and the record.
    // Lesson 44b: the people a User cell (and the User form's "Default option") can pick
    collaborators: {
      method: 'GET',
      path: '/tables/:id/collaborators',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: z.array(Collaborator),
        401: Message,
        404: Message,
      },
      summary: "The users of a table's base",
    },
    addChoice: {
      method: 'POST',
      path: '/records/:id/choices',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ fieldId: z.string(), name: z.string().trim().min(1).max(CHOICE_NAME_MAX) }),
      responses: {
        200: z.object({ field: FieldSummary, record: RecordRow }),
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Add an option to a single or multiple select field and put it in a cell (a multiple select appends it)',
    },

    // Lesson 36: right-click a record → Delete record. A list of ids, like airtable.com's destroyMultipleRows, so
    // deleting several selected records (lesson 39) uses the same route. Ids that aren't in this table are skipped.
    // Answers how many were deleted and the table's new row count. POST, not DELETE: a DELETE with a body is
    // something some proxies drop.
    deleteRecords: {
      method: 'POST',
      path: '/tables/:id/records/delete',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ recordIds: z.array(z.string()).min(1).max(1000) }),
      responses: {
        200: z.object({ deleted: z.number().int(), total: z.number().int() }),
        401: Message,
        404: Message,
      },
      summary: 'Delete records from a table',
    },
        // Right-click a selection → "Delete all selected records" (lesson 39). The rows are given by their PLACE in the
    // table (row 0 = the first, in position order), as ranges: a selection can cover rows whose page was never
    // loaded (Shift+click far down, or the header checkbox on 100k rows), so the browser doesn't know their ids.
    // { from: 0, to: 99999 } = every row of a 100k table in one small request. Overlapping ranges are fine.
    deleteRows: {
      method: 'POST',
      path: '/tables/:id/records/delete-rows',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        ranges: z
          .array(
            z
              .object({ from: z.number().int().min(0), to: z.number().int().min(0) })
              .refine((r) => r.from <= r.to, 'A range ends before it starts'),
          )
          .min(1)
          .max(10000),
        // lesson 46: the rows are numbered in the grid's order, so the server must number them the same way
        sort: z.string().max(1000).optional(),
        // lesson 47a: only the rows the view shows are numbered, like the grid
        filter: z.string().max(FILTER_PARAM_MAX).optional(),
      }),
      responses: {
        200: z.object({ deleted: z.number().int(), total: z.number().int() }),
        400: Message,
        401: Message,
        404: Message,
      },
      summary: 'Delete rows by their place in the table',
    },
    
    // "+ Add or import" → Start from scratch (lesson 29): a new table at the end of the tab bar, named "Table N"
    // (the first unused number, like airtable.com), with the same 6 fields and 3 empty records as a new base.
    // The path starts at the base because the table does not exist yet: it is created INSIDE that base.
    create: {
      method: 'POST',
      path: '/bases/:baseId/tables',
      pathParams: z.object({ baseId: z.string() }),
      body: z.object({}),
      responses: {
        201: TableWithViews, // with its one "Grid view" (lesson 30b)
        401: Message,
        404: Message, // no such base, someone else's, or in the trash
      },
      summary: 'Add a table to a base',
    },
    // Table ⌄ menu → Rename table, or double-click a tab. 255 = our own limit, like bases.rename.
    rename: {
      method: 'PATCH',
      path: '/tables/:id',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        name: z.string().trim().min(1, 'Enter a name').max(255, 'That name is too long'),
      }),
      responses: {
        200: TableSummary,
        401: Message,
        404: Message,
      },
      summary: 'Rename a table',
    },
    // Table ⌄ menu → Duplicate table (lesson 29b): a copy with the same fields, at the end of the tab bar, named
    // "{name} copy". records: true = the "Duplicate records" switch was on, so every row is copied too.
    duplicate: {
      method: 'POST',
      path: '/tables/:id/duplicate',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ records: z.boolean() }),
      responses: {
        201: TableWithViews, // with copies of the source's views (lesson 30b)
        401: Message,
        404: Message,
      },
      summary: 'Duplicate a table (fields, and records if asked)',
    },
    // Table ⌄ menu → Delete table (lesson 29b). Soft delete like bases: deletedAt is set and the table leaves the
    // tab bar. A base keeps at least one table (airtable.com greys out Delete on the last one): 409 if you try.
    remove: {
      method: 'DELETE',
      path: '/tables/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: TableSummary,
        401: Message,
        404: Message,
        409: Message, // it is the base's last table
      },
      summary: 'Delete a table (soft delete)',
    },
  },
  // ---- Lesson 30b: views (the view sidebar) ----
  views: {
    // Create new... → Grid → "Create new view": a grid view at the end of the sidebar. The name comes from the
    // dialog (it suggests "Grid N"). The path starts at the table: the view is created INSIDE it.
    create: {
      method: 'POST',
      path: '/tables/:tableId/views',
      pathParams: z.object({ tableId: z.string() }),
      body: z.object({ name: ViewName, type: z.enum(VIEW_TYPES).default('grid') }),
      responses: {
        201: ViewSummary,
        401: Message,
        404: Message, // no such table, someone else's, or deleted
      },
      summary: 'Add a grid or list view to a table',
    },
    // View menu → Rename view (in the sidebar row), or the name box after Duplicate view
    rename: {
      method: 'PATCH',
      path: '/views/:id',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ name: ViewName }),
      responses: {
        200: ViewSummary,
        401: Message,
        404: Message,
      },
      summary: 'Rename a view',
    },
    // View menu → Duplicate view: "{name} copy" at the end of the sidebar. No confirmation on airtable.com.
    duplicate: {
      method: 'POST',
      path: '/views/:id/duplicate',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: {
        201: ViewSummary,
        401: Message,
        404: Message,
      },
      summary: 'Duplicate a view',
    },
    // View menu → Delete view: gone at once (no confirmation, no trash on airtable.com). A table keeps at least
    // one view (Delete view is greyed out on the last one): 409 if you try.
    remove: {
      method: 'DELETE',
      path: '/views/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: ViewSummary,
        401: Message,
        404: Message,
        409: Message, // it is the table's last view
      },
      summary: 'Delete a view',
    },
    // Lesson 37: the grid's column widths for this view (only the changed ones; the rest are 180)
    columnWidths: {
      method: 'GET',
      path: '/views/:id/column-widths',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: z.object({ columnWidths: ColumnWidths, headerHeight: z.number().int() }),
        401: Message,
        404: Message,
      },
      summary: "A view's column widths and header height",
    },
    // Lesson 37: a column header's right edge was dragged. Saves one column's width in this view (airtable.com:
    // view/resizeColumn). Answers all the view's widths.
    resizeColumn: {
      method: 'POST',
      path: '/views/:id/resize-column',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        fieldId: z.string(),
        width: z.number().int().min(MIN_COLUMN_WIDTH).max(MAX_COLUMN_WIDTH),
      }),
      responses: {
        200: z.object({ columnWidths: ColumnWidths }),
        400: Message,
        401: Message,
        404: Message, // no such view, or the field isn't in its table
      },
      summary: 'Change the width of one column in a view',
    },
    // A header's bottom edge was dragged: the whole header row's new height in this view
    resizeHeader: {
      method: 'POST',
      path: '/views/:id/resize-header',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ height: z.number().int().min(MIN_HEADER_HEIGHT).max(MAX_HEADER_HEIGHT) }),
      responses: {
        200: z.object({ headerHeight: z.number().int() }),
        400: Message,
        401: Message,
        404: Message,
      },
      summary: "Change the height of a view's header row",
    },
    // Lesson 45: which fields this view hides and its field order (both lists of field ids; see ViewColumns)
    columns: {
      method: 'GET',
      path: '/views/:id/columns',
      pathParams: z.object({ id: z.string() }),
      responses: { 200: ViewColumns, 401: Message, 404: Message },
      summary: "A view's hidden fields and field order",
    },
    // Lesson 45: the Hide fields switches, Hide all / Show all and the column menu's "Hide field" (airtable.com:
    // view/showOrHideColumns and view/showOrHideAllColumns; ours is one route for a list of fields).
    // 400 when the list has the primary field (it can't be hidden) or a field of another table.
    showOrHide: {
      method: 'POST',
      path: '/views/:id/show-or-hide',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ fieldIds: z.array(z.string()).min(1).max(1000), hidden: z.boolean() }),
      responses: { 200: ViewColumns, 400: Message, 401: Message, 404: Message },
      summary: 'Hide or show fields in a view',
    },
    // Lesson 45: a row dragged in the Hide fields list (airtable.com: view/moveOverallColumns). index = its new
    // place among the fields after the primary one (0 = right after it); past the end = last.
    moveField: {
      method: 'POST',
      path: '/views/:id/move-field',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ fieldId: z.string(), index: z.number().int().min(0) }),
      responses: { 200: ViewColumns, 400: Message, 401: Message, 404: Message },
      summary: 'Move a field to another place in a view',
    },
    // Lesson 46: a view's sorts (airtable.com: view/applySorts saves them all at once, so does ours).
    // Lesson 46b: with the auto-sort switch.
    sorts: {
      method: 'GET',
      path: '/views/:id/sorts',
      pathParams: z.object({ id: z.string() }),
      responses: { 200: ViewSortState, 401: Message, 404: Message },
      summary: "A view's sorts and its auto-sort switch",
    },
    // The whole list every time (add, remove, change a field or direction, drag). 400: a field of another table,
    // or the same field twice.
    applySorts: {
      method: 'POST',
      path: '/views/:id/sorts',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ sorts: ViewSorts }),
      responses: { 200: ViewSortState, 400: Message, 401: Message, 404: Message },
      summary: "Replace a view's sorts",
    },
    // Lesson 46b: "Automatically sort records" on / off
    autoSort: {
      method: 'POST',
      path: '/views/:id/auto-sort',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ on: z.boolean() }),
      responses: { 200: ViewSortState, 401: Message, 404: Message },
      summary: 'Turn automatic sorting on or off',
    },
    // Lesson 46b: the "Sort" button (switch off): put the rows in the sort's order once. sorted = rows that moved.
    sortOnce: {
      method: 'POST',
      path: '/views/:id/sort-once',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: { 200: z.object({ sorted: z.number().int() }), 400: Message, 401: Message, 404: Message },
      summary: "Reorder a table's rows by a view's sorts, once",
    },
    // Lesson 48: a view's group levels (the whole list each time, like sorts). 400: a field of another table, or the
    // same field twice.
    groups: {
      method: 'GET',
      path: '/views/:id/groups',
      pathParams: z.object({ id: z.string() }),
      responses: { 200: ViewGroups, 401: Message, 404: Message },
      summary: "A view's group levels",
    },
    applyGroups: {
      method: 'POST',
      path: '/views/:id/groups',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ groups: ViewGroups }),
      responses: { 200: ViewGroups, 400: Message, 401: Message, 404: Message },
      summary: "Replace a view's group levels",
    },
    // Lesson 47a: a view's filter conditions (the whole list each time, like sorts)
    filters: {
      method: 'GET',
      path: '/views/:id/filters',
      pathParams: z.object({ id: z.string() }),
      responses: { 200: ViewFilters, 401: Message, 404: Message },
      summary: "A view's filter conditions",
    },
    // 400: a field of another table, an operator the field's type doesn't have, a value that doesn't fit
    applyFilters: {
      method: 'POST',
      path: '/views/:id/filters',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ filters: ViewFilters }),
      responses: { 200: ViewFilters, 400: Message, 401: Message, 404: Message },
      summary: "Replace a view's filter conditions",
    },
    // Lesson 46c: the frozen columns divider was dropped (airtable.com: view/updateFrozenColumnCount)
    freeze: {
      method: 'POST',
      path: '/views/:id/freeze',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ count: z.number().int().min(1).max(FROZEN_MAX) }),
      responses: { 200: ViewColumns, 401: Message, 404: Message },
      summary: 'Set how many columns a view freezes',
    },
  },
  imports: {
    // Lesson 33c. Step 1, the upload itself, is NOT in the contract: POST /api/imports takes the raw CSV file as the
    // request body (streamed to disk), which ts-rest can't describe. It answers an ImportPreview (above).
    // Step 2: "Import your file" → Create a new table → Next. The API reads the uploaded file again and adds the
    // table, its fields and every row. The path starts at the upload: :id is ImportPreview.id.
    createTable: {
      method: 'POST',
      path: '/imports/:id/table',
      pathParams: z.object({ id: z.string() }),
      // What the preview was set to: header line on/off, and the fields to make, in order (the first = the primary
      // field). column = the CSV column's index; the columns left out (All Fields) are simply not listed.
      body: z.object({
        baseId: z.string(),
        useHeaderRow: z.boolean(),
        fields: z
          .array(z.object({ column: z.number().int().min(0), name: z.string().max(255), type: ImportType }))
          .min(1, 'Pick at least one field'),
      }),
      responses: {
        201: TableWithViews, // the new table with its "Grid view", like tables.create
        400: Message, // a field the file's values don't fit, a column listed twice, a checkbox as primary
        401: Message,
        404: Message, // the upload is unknown / expired / someone else's, or the base isn't the user's
      },
      summary: 'Turn an uploaded CSV file into a new table',
    },
  },
});
