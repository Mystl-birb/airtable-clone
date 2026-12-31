import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RecordPage, RecordRow, TableDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';
import { todayIso } from '@/lib/format/dates';

// Lesson 33: a table's records come in pages of PAGE_SIZE rows (100 = ours; the API allows up to 500).
// The grid asks only for the pages under the visible rows, so a 100k-row table never loads all at once.
export const PAGE_SIZE = 100;

// One page as a TanStack Query "recipe" (key + fetch function), shared by every page the grid asks for.
// Key ['tables', id, 'records', sort, filter, page]: invalidating ['tables', id, 'records'] still refreshes every
// page at once. Lesson 46/47a: the sort and the filter ('' = none) are in the key, so each sort/filter has its
// own cached pages. Every page carries `total`, the number of rows the view shows. null = 404.
export type RecordQuery = { sort: string; filter: string };
export const NO_QUERY: RecordQuery = { sort: '', filter: '' };
// sorted or filtered: a new or edited row's place (or whether it shows at all) is the server's call
const narrowed = (query: RecordQuery) => query.sort !== '' || query.filter !== '';

export function recordPageQuery(tableId: string, page: number, query: RecordQuery = NO_QUERY) {
  return queryOptions({
    queryKey: ['tables', tableId, 'records', query.sort, query.filter, page],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.records({
        params: { id: tableId },
        query: {
          offset: page * PAGE_SIZE,
          limit: PAGE_SIZE,
          sort: query.sort || undefined,
          filter: query.filter || undefined,
        },
        fetchOptions: { signal },
      });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load the records.');
      return res.body;
    },
    staleTime: 30_000, // ours: scrolling back to a page within 30 s reuses it without asking the API again
  });
}

// "+" under the last record / the Add pill's + (lesson 34): one empty record at the end of the table.
// Not optimistic: the API answers in a few ms and the row needs its real id anyway. Instead of reloading pages,
// the answer is written into the cache by hand:
// - every cached page gets the new total, so the grid (and its scrollbar) grows by one row;
// - the page the new row falls in gets the record added at its end, if that page is cached and ends right before
//   the new row. Otherwise (not cached, or out of step after quick clicks) that page is marked stale and loads
//   again when it's on screen.
export type AddRecordInput = {
  cells?: Record<string, unknown>;
  near?: { recordId: string; side: 'above' | 'below'; duplicate?: boolean };
};

export function useAddRecord(tableId: string, query: RecordQuery = NO_QUERY) {
  const queryClient = useQueryClient();
  return useMutation({
    // Lesson 48: cells = a group's values (its "+" row), so the new row starts in that group
    // near = next to a record (record menu: Insert above / below, Duplicate)
    mutationFn: async ({ cells, near }: AddRecordInput = {}) => {
      // Lesson 43: today = the user's own date, for date fields that start on the current date
      // Lesson 47c: the view's sort + filter, so the answer says where the row is in THIS view (or that it's hidden)
      const res = await browserApi.tables.addRecord({
        params: { id: tableId },
        body: { today: todayIso(), sort: query.sort || undefined, filter: query.filter || undefined, cells, near },
      });
      if (res.status !== 201) throw new Error('Could not add the record.');
      return res.body;
    },
    onSuccess: ({ record, total }, input) => {
      // Next to a record: every row after it moved down one, so the cached pages are all off by one. Reload them and
      // WAIT (a returned promise is awaited before mutate()'s own onSuccess), so the grid selects the new row only
      // once the rows on screen are the new ones.
      if (input?.near) return queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] });
      // Lesson 46/47a: sorted, the new (empty) row's place depends on the sort; filtered, the table's total isn't
      // the view's and the row may not even match: let the server say
      if (narrowed(query)) {
        void queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] });
        return;
      }
      const index = total - 1; // the new record is the last row (by position)
      queryClient.setQueriesData<RecordPage | null>(
        { queryKey: ['tables', tableId, 'records'] },
        (page) => page && { ...page, total },
      );
      const { queryKey } = recordPageQuery(tableId, Math.floor(index / PAGE_SIZE));
      const page = queryClient.getQueryData(queryKey);
      if (page && page.offset + page.records.length === index) {
        queryClient.setQueryData(queryKey, { ...page, records: [...page.records, record] });
      } else {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

// Lesson 35: one cell typed into, or a checkbox ticked. OPTIMISTIC, unlike adding a row: the cell already shows the
// new value before the API answers, because the grid has everything it needs (the record id and the value).
// - onMutate: write the value into whichever cached page holds the record, and remember the old value;
// - onError: put the old value back (the API said no, or the network failed);
// - onSuccess: replace the record with the API's copy (its cleanCells version is the truth).
// No cancelQueries before writing: a page that is loading while you edit would overwrite the new value with the
// old one, but cancelling it could leave that page stuck as "loading" for rows on screen. Edits come one at a time
// and pages load in a few ms, so the window is tiny; a reload of that page shows the saved value anyway.
// Python comparison: try: cache[k] = new; api.save() / except: cache[k] = old.
// Lesson 47c: locate = also ask for the record's place in the view (a "Row filtered" row that may match again).
// The answer: { record, visible (still matches the view's filter), index (its row number, only when located) }.
export type CellChange = { recordId: string; fieldId: string; value: unknown; locate?: boolean };

export function setCell(record: RecordRow, fieldId: string, value: unknown): RecordRow {
  const cells = { ...record.cells };
  if (value === null) delete cells[fieldId]; // null = empty: the key is removed, like the API does
  else cells[fieldId] = value;
  return { ...record, cells };
}

export function useUpdateCell(tableId: string, query: RecordQuery = NO_QUERY) {
  const queryClient = useQueryClient();
  const recordsKey = ['tables', tableId, 'records'];
  // Change the one record (by id) in every cached page that has it; the other pages are returned as they were
  const patch = (recordId: string, change: (record: RecordRow) => RecordRow) =>
    queryClient.setQueriesData<RecordPage | null>({ queryKey: recordsKey }, (page) =>
      page && page.records.some((r) => r.id === recordId)
        ? { ...page, records: page.records.map((r) => (r.id === recordId ? change(r) : r)) }
        : page,
    );

  return useMutation({
    mutationFn: async ({ recordId, fieldId, value, locate }: CellChange) => {
      const res = await browserApi.tables.updateCell({
        params: { id: recordId },
        body: { fieldId, value, sort: query.sort || undefined, filter: query.filter || undefined, locate },
      });
      if (res.status !== 200) throw new Error('Could not save the cell.');
      return res.body;
    },
    onMutate: ({ recordId, fieldId, value }) => {
      let previous: unknown = null;
      for (const [, page] of queryClient.getQueriesData<RecordPage | null>({ queryKey: recordsKey })) {
        const record = page?.records.find((r) => r.id === recordId);
        if (record) previous = record.cells[fieldId] ?? null;
      }
      patch(recordId, (r) => setCell(r, fieldId, value));
      return { previous };
    },
    onError: (_error, { recordId, fieldId }, context) => {
      if (context) patch(recordId, (r) => setCell(r, fieldId, context.previous));
    },
    onSuccess: ({ record }) => {
      patch(record.id, () => record);
      if (narrowed(query)) void queryClient.invalidateQueries({ queryKey: recordsKey });
    },
  });
}


// Lesson 42: 'Add option: <name>' in a single select cell. The API adds the option to the field (or reuses one
// with that exact name) and puts it in the cell, in one go. Not optimistic: the option's id and colour come from
// the API. Both answers are written into the cache by hand: the field into ['tables', id] (the column's options),
// the record into whichever cached page has it.
export function useAddChoice(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { recordId: string; fieldId: string; name: string }) => {
      const res = await browserApi.tables.addChoice({
        params: { id: body.recordId },
        body: { fieldId: body.fieldId, name: body.name },
      });
      if (res.status !== 200) throw new Error('Could not add the option.');
      return res.body;
    },
    onSuccess: ({ field, record }) => {
      queryClient.setQueryData<TableDetail | null>(['tables', tableId], (table) =>
        table ? { ...table, fields: table.fields.map((f) => (f.id === field.id ? field : f)) } : table,
      );
      queryClient.setQueriesData<RecordPage | null>({ queryKey: ['tables', tableId, 'records'] }, (page) =>
        page && page.records.some((r) => r.id === record.id)
          ? { ...page, records: page.records.map((r) => (r.id === record.id ? record : r)) }
          : page,
      );
    },
  });
}


// Lesson 36: delete records (the record menu's Delete record). Optimistic too, but only for a moment: every row
// after a deleted one moves up one place, so every later page changes, and fixing them all by hand isn't worth it.
// - onMutate: stop page loads in flight (they could bring the record back), take the records out of the cached
//   pages and lower every page's total, so the row disappears at once;
// - onSettled (after success OR error): reload the table's pages. The API's answer says which row is where; after an
//   error the record simply comes back.
// cancelQueries is safe here (lesson 35 avoided it) because onSettled always loads the pages again afterwards.
export function useDeleteRecords(tableId: string) {
  const queryClient = useQueryClient();
  const recordsKey = ['tables', tableId, 'records'];
  return useMutation({
    mutationFn: async (recordIds: string[]) => {
      const res = await browserApi.tables.deleteRecords({ params: { id: tableId }, body: { recordIds } });
      if (res.status !== 200) throw new Error('Could not delete the records.');
      return res.body;
    },
    onMutate: async (recordIds) => {
      await queryClient.cancelQueries({ queryKey: recordsKey });
      const gone = new Set(recordIds); // Python: a set, so "is this id deleted?" is one quick lookup
      queryClient.setQueriesData<RecordPage | null>({ queryKey: recordsKey }, (page) =>
        page && {
          ...page,
          total: page.total - recordIds.length,
          records: page.records.filter((r) => !gone.has(r.id)),
        },
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: recordsKey }),
  });
}

// Lesson 39: "Delete all selected records" (a range of cells over several rows, or ticked rows). The rows are sent
// by their PLACE in the table (ranges of row numbers), not by record id: "select all" in a 100k table covers rows
// whose pages never loaded, so their ids aren't known here. Not optimistic: the API deletes them in one statement
// (about 1 s for 100k rows), then every page of the table loads again with the new total.
export type RowRange = { from: number; to: number };

export function useDeleteRows(tableId: string, query: RecordQuery = NO_QUERY) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ranges: RowRange[]) => {
       const res = await browserApi.tables.deleteRows({
        params: { id: tableId },
        body: { ranges, sort: query.sort || undefined, filter: query.filter || undefined },
      });
      if (res.status !== 200) throw new Error('Could not delete the records.');
      return res.body;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] }),
  });
}

// The generator's mutation key: the grid watches it (useIsMutating) to say "Adding … records" at the bottom
export const generateKey = (tableId: string | undefined) => ['tables', tableId, 'generate'] as const;

// "Add 100,000 test rows" (lesson 33, ours): the API makes the rows in one SQL statement (a few seconds), then
// every cached page of this table is marked old and the visible ones load again, with the new total.
export function useGenerateRecords(tableId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: generateKey(tableId),
    mutationFn: async (count: number) => {
      const res = await browserApi.tables.generate({ params: { id: tableId! }, body: { count } });
      if (res.status !== 201) throw new Error('Could not add the rows.');
      return res.body;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] }),
  });
}

// Lesson 44b: the people a User cell can hold (the table's base users: the owner alone until sharing, lesson 52).
// Shared by every User cell and the User form, so one request per table; they rarely change (staleTime 5 min).
export function useCollaborators(tableId: string) {
  return useQuery({
    queryKey: ['tables', tableId, 'collaborators'],
    queryFn: async () => {
      const res = await browserApi.tables.collaborators({ params: { id: tableId } });
      if (res.status !== 200) throw new Error('Could not load the users.');
      return res.body;
    },
    staleTime: 5 * 60_000,
  });
}

// Lesson 44b: a file into an Attachment cell. XMLHttpRequest for the same reason as the CSV upload (lesson 33c):
// fetch() can't report how much of the body has been sent, the progress bar needs it. The answer is the record
// with its new cell, written into whichever cached page holds it (like useUpdateCell's onSuccess).
type AttachmentUpload = {
  recordId: string;
  fieldId: string;
  file: File;
  signal: AbortSignal;
  onProgress: (percent: number) => void;
};
function uploadAttachment({ recordId, fieldId, file, signal, onProgress }: AttachmentUpload): Promise<RecordRow> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/records/${encodeURIComponent(recordId)}/attachments?fieldId=${encodeURIComponent(fieldId)}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status !== 201) {
        reject(new Error(xhr.response?.message ?? 'The file could not be uploaded.'));
        return;
      }
      const record = xhr.response as RecordRow | null;
      if (record && typeof record.id === 'string' && record.cells) resolve(record);
      else reject(new Error('The server sent an unexpected answer.'));
    };
    xhr.onerror = () => reject(new Error('Network error: the file was not uploaded.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export function useUploadAttachment(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadAttachment,
    onSuccess: (record) =>
      queryClient.setQueriesData<RecordPage | null>({ queryKey: ['tables', tableId, 'records'] }, (page) =>
        page && page.records.some((r) => r.id === record.id)
          ? { ...page, records: page.records.map((r) => (r.id === record.id ? record : r)) }
          : page,
      ),
  });
}
