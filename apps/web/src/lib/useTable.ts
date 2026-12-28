import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreatableFieldType, TableDetail } from '@airtable/contract';
import { browserApi } from './api';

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