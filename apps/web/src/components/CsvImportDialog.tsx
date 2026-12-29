'use client';

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import type { TableSummary } from '@airtable/contract';
import { AppIcon, type IconName } from './AppIcon';
import { CsvImportTarget } from './CsvImportTarget';
import { CsvImportPreview, type ImportChoice } from './CsvImportPreview';
import { useImportCsv, useUploadCsv } from '@/lib/useCsvImport';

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

const SOURCES: { label: string; icon: IconName }[] = [
  { label: 'Local Files', icon: 'Laptop' },
  { label: 'Link (URL)', icon: 'Link' },
  { label: 'Google Drive', icon: 'GoogleDrive' },
  { label: 'OneDrive', icon: 'MicrosoftOnedrive' },
  { label: 'Box', icon: 'Box' },
  { label: 'Dropbox', icon: 'Dropbox' },
];

export function CsvImportDialog({
  baseId,
  baseName,
  tables,
  onClose,
  onImported,
}: {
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
    if (!/\.csv$/i.test(picked.name)) {
      setError('Only .csv files can be imported here.');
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

// Steps 1-3: the 750x480 window. Lesson 44b: exported for Attachment cells too (airtable.com uses the same window,
// "Add attachment"); accept = the picker's file filter (the CSV import: .csv only; attachments: any file).
export function FileWindow({
  accept = '.csv,text/csv',
  file,
  percent,
  error,
  onChoose,
  onClear,
  onUpload,
  onCancelUpload,
  onClose,
}: {
  accept?: string;
  file: File | null;
  percent: number | null; // null = not uploading
  error: string | null;
  onChoose: (file: File) => void;
  onClear: () => void;
  onUpload: () => void;
  onCancelUpload: () => void;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const browseRef = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  const uploading = percent !== null;

  // Focus starts on "browse files", like airtable.com (Uppy focuses it)
  useEffect(() => {
    browseRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Drag and drop: the browser opens a dropped file as a page unless dragover/drop call preventDefault().
  // dragleave also fires when the pointer moves onto a child, so we only stop when it really left the panel.
  function onDragOver(e: DragEvent) {
    if (uploading || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    setDragging(true);
  }
  function onDragLeave(e: DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped && !uploading) onChoose(dropped);
  }

  return createPortal(
    <>
      <div className="create-dialog__backdrop" onClick={onClose} />
      <div className="create-dialog__layer">
        <div className="csv-window" role="dialog" aria-modal="true" aria-label="Add attachment">
          <div className="csv-window__sources" role="tablist">
            {SOURCES.map((s, i) => (
              <button
                key={s.label}
                type="button"
                role="tab"
                aria-selected={i === 0}
                className="csv-window__source"
              >
                <AppIcon name={s.icon} size={16} />
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          <div
            className={`csv-window__panel${dragging ? ' is-dragging' : ''}`}
            role="tabpanel"
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
          >
            {/* The real file picker, hidden: "browse files" clicks it. value = '' afterwards, so picking the same
                file again still fires onChange. */}
            <input
              ref={inputRef}
              type="file"
              accept={accept || undefined}
              hidden
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) onChoose(picked);
                e.target.value = '';
              }}
            />
            {/* Shown while a file is dragged over the panel (blue dashed box + arrow) */}
            <div className="csv-window__drop-hint" aria-hidden="true">
              Drop files here
            </div>

            {file ? (
              <>
                <div className="csv-window__bar">
                  <button type="button" className="csv-window__clear" onClick={uploading ? onCancelUpload : onClear}>
                    Clear all files
                  </button>
                  <div className="csv-window__title" role="heading" aria-level={2}>
                    {uploading ? 'Uploading 1 file' : '1 file selected'}
                  </div>
                </div>
                <div className="csv-window__files">
                  <FileCard file={file} percent={percent} onRemove={uploading ? onCancelUpload : onClear} />
                </div>
                {uploading ? (
                  <div className="csv-status">
                    <div
                      className="csv-status__progress"
                      role="progressbar"
                      aria-label={`${percent}%`}
                      style={{ width: `${percent}%` }}
                    />
                    <div className="csv-status__content">
                      {/* ours: a plain blue arc in place of Uppy's spinner (its path wasn't captured) */}
                      <svg className="csv-status__spinner" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                        <path d="M7 0a7 7 0 1 0 7 7h-1.5A5.5 5.5 0 1 1 7 1.5z" />
                      </svg>
                      <span className="csv-status__text">Uploading: {percent}%</span>
                    </div>
                    <div className="csv-status__actions">
                      <button type="button" className="csv-status__circle" aria-label="Pause" title="Pause">
                        <CircleIcon kind="pause" />
                      </button>
                      <button
                        type="button"
                        className="csv-status__circle"
                        aria-label="Clear all files"
                        title="Clear all files"
                        onClick={onCancelUpload}
                      >
                        <CircleIcon kind="cancel" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="csv-status csv-status--waiting">
                    {error && <span className="csv-status__error">{error}</span>}
                    <button type="button" className="csv-status__upload" onClick={onUpload}>
                      Upload 1 file
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="csv-window__add">
                <div className="csv-window__add-title">
                  Drop files here or{' '}
                  <button
                    ref={browseRef}
                    type="button"
                    className="csv-window__browse"
                    onClick={() => inputRef.current?.click()}
                  >
                    browse files
                  </button>
                </div>
                {error && <p className="csv-window__error">{error}</p>}
              </div>
            )}
          </div>

          <button type="button" className="csv-window__close" aria-label="Close dialog" onClick={onClose}>
            <AppIcon name="X" size={16} />
          </button>
        </div>
      </div>
    </>,
    document.querySelector('.app') ?? document.body,
  );
}

// The picked file: a grey tile with a document icon, the name and the size; while uploading the tile darkens and
// shows a progress ring (its pause button is decorative). The round × removes the file.
function FileCard({ file, percent, onRemove }: { file: File; percent: number | null; onRemove: () => void }) {
  const CIRCLE = 94.2; // the ring's length: 2 × π × 15
  return (
    <div className={`csv-file${percent !== null ? ' is-uploading' : ''}`} role="listitem">
      <div className="csv-file__preview">
        {/* Uppy's look for a text file: a white page with four lines on rgb(90,94,105) (drawn after Uppy's
            source, which airtable.com uses; sizes from the screenshot) */}
        <svg className="csv-file__page" viewBox="0 0 58 76" aria-hidden="true">
          <rect width="58" height="76" rx="3" fill="#fff" />
          <g fill="rgb(90, 94, 105)" transform="translate(6.25 15.25) scale(1.82)">
            <path d="M4.5 7h13a.5.5 0 1 1 0 1h-13a.5.5 0 0 1 0-1zm0 3h15a.5.5 0 1 1 0 1h-15a.5.5 0 1 1 0-1zm0 3h15a.5.5 0 1 1 0 1h-15a.5.5 0 1 1 0-1zm0 3h10a.5.5 0 1 1 0 1h-10a.5.5 0 1 1 0-1z" />
          </g>
        </svg>
        {percent !== null && (
          <button type="button" className="csv-file__progress" aria-label="Pause upload" title="Pause upload">
            <svg viewBox="0 0 36 36" width="55" height="55" aria-hidden="true">
              <circle className="csv-file__ring-bg" r="15" cx="18" cy="18" strokeWidth="2" fill="none" />
              <circle
                className="csv-file__ring"
                r="15"
                cx="18"
                cy="18"
                strokeWidth="2"
                fill="none"
                transform="rotate(-90 18 18)"
                strokeDasharray={CIRCLE}
                strokeDashoffset={CIRCLE - (CIRCLE / 100) * percent}
              />
              <g className="csv-file__pause" transform="translate(14.5 13)">
                <rect width="2" height="10" />
                <rect x="5" width="2" height="10" />
              </g>
            </svg>
          </button>
        )}
      </div>
      <div className="csv-file__info">
        <div className="csv-file__name">{file.name}</div>
        <div className="csv-file__size">{prettyBytes(file.size)}</div>
      </div>
      <button type="button" className="csv-file__remove" aria-label="Remove file" title="Remove file" onClick={onRemove}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M9 0C4.034 0 0 4.034 0 9s4.034 9 9 9 9-4.034 9-9-4.034-9-9-9z" />
          <path fill="#fff" d="M13 12.222l-.778.778L9 9.778 5.778 13 5 12.222 8.222 9 5 5.778 5.778 5 9 8.222 12.222 5l.778.778L9.778 9z" />
        </svg>
      </button>
    </div>
  );
}

// The status bar's round grey buttons (Uppy's icons: a 16px grey circle with a white pause / ×)
function CircleIcon({ kind }: { kind: 'pause' | 'cancel' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle fill="#888" cx="8" cy="8" r="8" />
      {kind === 'pause' ? (
        <path fill="#fff" d="M5 4.5h2v7H5v-7zm4 0h2v7H9v-7z" />
      ) : (
        <path
          fill="#fff"
          d="M9.283 8l2.567 2.567-1.283 1.283L8 9.283 5.433 11.85 4.15 10.567 6.717 8 4.15 5.433 5.433 4.15 8 6.717l2.567-2.567 1.283 1.283z"
        />
      )}
    </svg>
  );
}

// 248 → "248 B", 5788498 → "5.5 MB" (Uppy's rule: one decimal under 10, none from 10 up)
function prettyBytes(bytes: number) {
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = bytes > 0 ? Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1) : 0;
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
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