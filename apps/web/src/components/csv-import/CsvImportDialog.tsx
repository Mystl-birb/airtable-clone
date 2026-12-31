'use client';

import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TableSummary } from '@airtable/contract';
import { CsvImportTarget } from './CsvImportTarget';
import { CsvImportPreview, type ImportChoice } from './CsvImportPreview';
import { IMPORT_FILES, type ImportFileKind, useImportCsv, useUploadCsv } from '@/lib/tables/useCsvImport';
import { FileWindow } from './CsvFileWindow';

// "+ Add or import" → CSV file (lesson 33c; measured on airtable.com, scratchpad base11/). The steps:
//   1. a 750x480 window: source tabs on the left (only Local Files works, the rest are decorative), a drop zone
//      ("Drop files here or browse files") on the right. airtable.com uses Uppy (an open-source upload widget);
//      we copy its look with our own markup.
//   2. a file is picked: "1 file selected", its card (name + size), "Upload 1 file".
//   3. uploading: "Uploading: 37%", a 2px progress bar; × stops the upload (pause is decorative).
//   4. the file is sent, the server reads it: the whole page dims, "Loading your data…".
//   5. "Import your file" (CsvImportTarget): Create a new table → Next. Lesson 33c-2 puts the preview between.
// While the server builds the table we show the dim page again with "Importing your data…" (ours: airtable.com's
// look for that moment was not captured: the capture never clicked Import).
// kind 'excel' (ours) = "Microsoft Excel" in the same menu: the same window and steps, for an .xlsx file.

export function CsvImportDialog({
  kind,
  baseId,
  baseName,
  tables,
  onClose,
  onImported,
}: {
  kind: ImportFileKind;
  baseId: string;
  baseName: string;
  tables: TableSummary[];
  onClose: () => void;
  onImported: (tableId: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false); // Next was pressed on "Import your file"
  const abortRef = useRef<AbortController | null>(null); // the running upload's stop button
  const upload = useUploadCsv();
  const importCsv = useImportCsv(baseId);

  // Closing at any step also stops an upload that is still running
  const close = useCallback(() => {
    abortRef.current?.abort();
    onClose();
  }, [onClose]);

  function choose(picked: File) {
    // ours: airtable.com's file picker only offers .csv; what it does with a dropped .xlsx was not captured
    if (!IMPORT_FILES[kind].pattern.test(picked.name)) {
      setError(IMPORT_FILES[kind].wrong);
      return;
    }
    setError(null);
    setFile(picked);
  }

  function startUpload() {
    if (!file) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setPercent(0);
    setError(null);
    upload.mutate(
      { file, signal: controller.signal, onProgress: setPercent },
      { onError: (e) => e.name !== 'AbortError' && setError(e.message) },
    );
  }

  // × in the status bar: stop sending and go back to "1 file selected". reset() forgets the stopped mutation,
  // so its "cancelled" error never shows.
  function cancelUpload() {
    abortRef.current?.abort();
    upload.reset();
  }

  function startImport(choice: ImportChoice) {
    if (!upload.data) return;
    importCsv.mutate({ uploadId: upload.data.id, choice }, { onSuccess: (table) => onImported(table.id) });
  }

  if (importCsv.isPending) return <LoadingOverlay text="Importing your data…" />;
  if (upload.data && previewing) {
    return (
      <CsvImportPreview
        preview={upload.data}
        baseName={baseName}
        error={importCsv.error?.message ?? null}
        onImport={startImport}
        onStop={close}
      />
    );
  }
  if (upload.data) {
    return <CsvImportTarget tables={tables} onCancel={close} onNext={() => setPreviewing(true)} />;
  }
  // Every byte is out; the server is still reading the file (step 4)
  if (upload.isPending && percent === 100) return <LoadingOverlay text="Loading your data…" />;

  return (
    <FileWindow
      accept={IMPORT_FILES[kind].accept}
      file={file}
      percent={upload.isPending ? percent : null}
      error={error}
      onChoose={choose}
      onClear={() => {
        setFile(null);
        setError(null);
      }}
      onUpload={startUpload}
      onCancelUpload={cancelUpload}
      onClose={close}
    />
  );
}

// Step 4 (and the import itself): the whole page dims, a spinner and one white heading in the middle.
// airtable.com: rgba(0,0,0,.5) fading in over .085s, z above every dialog.
export function LoadingOverlay({ text }: { text: string }) {
  return createPortal(
    <div className="csv-loading" role="status" aria-live="polite">
      <div className="csv-loading__inner">
        {/* ours: three white 90° arcs drawn from the screenshot (airtable.com's spinner paths weren't saved); the
            spin-and-shrink animation is airtable.com's spinScale (CSS) */}
        <svg className="csv-loading__spinner" viewBox="0 0 54 54" width="27" height="27" aria-hidden="true">
          <g fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round">
            <path d="M4.45 18.79A24 24 0 0 1 35.21 4.45" />
            <path d="M45.38 11.57A24 24 0 0 1 42.43 45.38" />
            <path d="M31.17 50.64A24 24 0 0 1 3.37 31.17" />
          </g>
        </svg>
        <h2 className="csv-loading__text">{text}</h2>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}
