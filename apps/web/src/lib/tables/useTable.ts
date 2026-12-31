import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreatableFieldType, DeletedField, FieldSummary, FieldType, TableDetail } from '@airtable/contract';
import { browserApi } from '@/lib/api';

// One table + its fields, in column order. Lesson 31: the toolbar's Hide fields / Group / Sort lists; lesson 32 will
// draw the grid's columns from it. Key ['tables', id]: its own family, apart from the base's ['bases', ...] keys.
// enabled: no request until the URL has a table id (the layout renders before TableGate fixes the URL).
// null = the API said 404 (deleted table or a wrong id).
export function useTable(id: string | undefined) {
  return useQuery({
    queryKey: ['tables', id],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.get({ params: { id: id! }, fetchOptions: { signal } });
      if (res.status === 404) return null;
      if (res.status !== 200) throw new Error('Could not load this table.');
      return res.body;
    },
    enabled: !!id,
  });
}

// Lesson 40: the Add-field popup's Create. The API answers with the new field; it is added to the end of the
// cached table's fields by hand (no reload), so the grid draws the new column at once. Not optimistic: the API
// picks the name when it's left empty, and the column needs the field's real id anyway.
// A 400 (a name that's already taken) becomes the error's message, which the popup shows.
export function useAddField(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    // options (lesson 41): the form's settings; the API checks them against the type's schema
    mutationFn: async (body: { name: string; type: CreatableFieldType; options?: Record<string, unknown> }) => {
      const res = await browserApi.tables.addField({ params: { id: tableId }, body });
      if (res.status === 400) throw new Error(res.body.message);
      if (res.status !== 201) throw new Error('Could not create the field.');
      return res.body;
    },
    onSuccess: (field) =>
      queryClient.setQueryData<TableDetail | null>(['tables', tableId], (table) =>
        table ? { ...table, fields: [...table.fields, field] } : table,
      ),
  });
}

// ---- Lesson 44: edit / delete a field ----

// The cached table with one field swapped for its new version (same place in the list)
function replaceField(table: TableDetail | null | undefined, field: FieldSummary) {
  return table ? { ...table, fields: table.fields.map((f) => (f.id === field.id ? field : f)) } : table;
}

// Edit field → Save, and the "Field updated" toast's undo (which saves the old settings back).
// After a TYPE change the API converted the cells, so the cached record pages are out of date: invalidating
// ['tables', id, 'records'] makes the pages on screen load again (the others load when scrolled to).
// Not optimistic: the conversion happens on the server, and a 400 (a taken name) must keep the form open.
export function useUpdateField(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { fieldId: string; name: string; type: FieldType; options: Record<string, unknown> }) => {
      const { fieldId, ...body } = input; // "rest" destructuring: body = every key except fieldId
      const res = await browserApi.tables.updateField({ params: { id: fieldId }, body });
      if (res.status === 400) throw new Error(res.body.message);
      if (res.status !== 200) throw new Error('Could not save the field.');
      return res.body;
    },
    onSuccess: (field) => {
      const old = queryClient.getQueryData<TableDetail | null>(['tables', tableId])?.fields.find((f) => f.id === field.id);
      queryClient.setQueryData<TableDetail | null>(['tables', tableId], (table) => replaceField(table, field));
      if (old?.type !== field.type) void queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] });
    },
  });
}

// Delete field. Optimistic, like airtable.com (the column goes at once): onMutate takes it out of the cached table
// and remembers the old table; onError puts that back. The answer (the field + its position) is what the toast's
// undo sends to useRestoreField; `index` = its place in the list, to put the column back in the same spot.
export function useDeleteField(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (fieldId: string) => {
      const res = await browserApi.tables.deleteField({ params: { id: fieldId }, body: {} });
      if (res.status !== 200) throw new Error('Could not delete the field.');
      return res.body;
    },
    onMutate: async (fieldId) => {
      await queryClient.cancelQueries({ queryKey: ['tables', tableId], exact: true });
      const before = queryClient.getQueryData<TableDetail | null>(['tables', tableId]);
      const index = before?.fields.findIndex((f) => f.id === fieldId) ?? -1;
      queryClient.setQueryData<TableDetail | null>(['tables', tableId], (table) =>
        table ? { ...table, fields: table.fields.filter((f) => f.id !== fieldId) } : table,
      );
      return { before, index }; // the "context": TanStack hands it to onError / onSuccess
    },
    onError: (_error, _fieldId, context) => {
      if (context?.before) queryClient.setQueryData(['tables', tableId], context.before);
    },
  });
}

// The toast's undo: the field made again with the same id, put back at `index` in the cached list. Its cells were
// never deleted, but the cached record pages may have dropped them since (any reload cleans out a deleted field's
// cells), so the pages load again too.
export function useRestoreField(tableId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ deleted }: { deleted: DeletedField; index: number }) => {
      const res = await browserApi.tables.restoreField({ params: { id: tableId }, body: deleted });
      if (res.status !== 201) throw new Error('Could not bring the field back.');
      return res.body;
    },
    onSuccess: (field, { index }) => {
      queryClient.setQueryData<TableDetail | null>(['tables', tableId], (table) => {
        if (!table) return table;
        const fields = table.fields.filter((f) => f.id !== field.id);
        // splice = Python's list.insert(index, field); -1 (unknown place) → the end
        fields.splice(index < 0 ? fields.length : index, 0, field);
        return { ...table, fields };
      });
      void queryClient.invalidateQueries({ queryKey: ['tables', tableId, 'records'] });
    },
  });
}