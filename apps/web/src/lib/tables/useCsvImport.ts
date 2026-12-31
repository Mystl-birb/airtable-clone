import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImportPreview, type BaseDetail } from '@airtable/contract';
import type { ImportChoice } from '@/components/csv-import/CsvImportPreview';
import { browserApi } from '@/lib/api';

// Lesson 33c: "+ Add or import" → CSV file. Two server calls, each a TanStack mutation.
// Microsoft Excel (ours) uses the same two calls: the server turns the .xlsx into a CSV first (excelToCsv).

export type ImportFileKind = 'csv' | 'excel';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; // an .xlsx file's MIME type

// The file picker's filter, the check on a picked / dropped file and the upload's Content-Type, per kind
export const IMPORT_FILES: Record<ImportFileKind, { accept: string; pattern: RegExp; wrong: string; type: string }> = {
  csv: { accept: '.csv,text/csv', pattern: /\.csv$/i, wrong: 'Only .csv files can be imported here.', type: 'text/csv' },
  excel: {
    accept: `.xlsx,${XLSX_TYPE}`,
    pattern: /\.xlsx$/i,
    wrong: 'Only Excel .xlsx files can be imported here.',
    type: XLSX_TYPE,
  },
};

type UploadArgs = {
  file: File;
  signal: AbortSignal; // abort() = the × in the status bar: the upload stops
  onProgress: (percent: number) => void; // 0-100, how much of the file has been SENT
};

// Step 1: send the file. Not through the ts-rest client: fetch() can't tell how much of a request body has been
// sent, and the upload bar needs exactly that. XMLHttpRequest (the browser's older request API) can: its
// xhr.upload "progress" events say how many bytes are out. We wrap it in a Promise so useMutation can await it.
// The body is the File itself: the browser streams it from disk, it is never read into JavaScript memory.
function uploadCsv({ file, signal, onProgress }: UploadArgs): Promise<ImportPreview> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/imports');
    // The server picks CSV or Excel from the file name; neither type is one Nest reads by itself, so the body
    // arrives unread and can be streamed to disk
    xhr.setRequestHeader('Content-Type', IMPORT_FILES[IMPORT_FILES.excel.pattern.test(file.name) ? 'excel' : 'csv'].type);
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name)); // headers only allow plain characters
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status !== 201) {
        reject(new Error(xhr.response?.message ?? 'The file could not be uploaded.'));
        return;
      }
      // The answer isn't type-checked by ts-rest here, so zod checks it (safeParse = no exception on bad data)
      const parsed = ImportPreview.safeParse(xhr.response);
      if (parsed.success) resolve(parsed.data);
      else reject(new Error('The server sent an unexpected answer.'));
    };
    xhr.onerror = () => reject(new Error('Network error: the file was not uploaded.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export function useUploadCsv() {
  return useMutation({ mutationFn: uploadCsv });
}

// Step 2: "Next" → the server turns the upload into a new table. Like useCreateTable: wait for the answer (the
// table id comes from the server), add the tab to the base page's cache at once, then refetch without waiting.
export function useImportCsv(baseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ uploadId, choice }: { uploadId: string; choice: ImportChoice }) => {
      const res = await browserApi.imports.createTable({ params: { id: uploadId }, body: { baseId, ...choice } });
      if (res.status === 201) return res.body;
      // 400 / 401 / 404 carry a message (e.g. "This upload has expired..."); any other status has an unknown body
      const known = res.status === 400 || res.status === 401 || res.status === 404;
      throw new Error(known ? res.body.message : 'The table could not be imported.');
    },
    onSuccess: (table) => {
      queryClient.setQueryData<BaseDetail | null>(['bases', 'detail', baseId], (old) =>
        old ? { ...old, tables: [...old.tables, table] } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['bases', 'detail', baseId] });
    },
  });
}