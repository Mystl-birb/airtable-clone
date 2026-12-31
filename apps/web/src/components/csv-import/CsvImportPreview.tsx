'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ImportFieldType, ImportPreview } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { CsvImportFieldMenu } from './CsvImportFieldMenu';
import { ImportFieldsMenu, ImportSettingsMenu } from './CsvImportMenus';
import { FIELD_ICON } from '@/lib/format/fieldIcons';

// Lesson 33c-2 + 33c-3: "Create a new table in {base}" (measured on airtable.com, scratchpad base11/ + base12/).
// The uploaded file's first rows in a small read-only grid, each column with its type, then Cancel / Import.
// 33c-3 makes its menus work, all on the browser side (nothing is sent until Import):
//   - a column header's ⌄ (CsvImportFieldMenu): rename it, change its type, make it the primary field
//   - "All Fields ⌄": leave columns out (the primary field always stays)
//   - "Other settings ⌄": "Auto-select field types" off = every column Long text (seen on airtable.com),
//     "Use first row as headers" off = the header line becomes the first row and the fields are "Field 1, 2…"
// Cancel, or a click on the dim page around it, asks "Are you sure you want to stop importing?" first.
// Decorative: the "something looks wrong." link. Skipped: the blue "Click to edit field name…" tip (a dismissible
// onboarding popup).

/** What Import sends: header line on/off and the fields, in order (the first = the primary field) */
export type ImportChoice = {
  useHeaderRow: boolean;
  fields: { column: number; name: string; type: ImportFieldType }[];
};

// How airtable.com names each type in the header's aria-label ("Score column header (Number field)")
const TYPE_LABEL: Record<ImportFieldType, string> = {
  singleLineText: 'Single line text',
  multilineText: 'Long text',
  number: 'Number',
  checkbox: 'Checkbox',
  date: 'Date',
  phoneNumber: 'Phone number',
  url: 'URL',
  email: 'Email',
};
const CHECKED = new Set(['true', 'yes', 'checked']); // the same words the API stores as a ticked box

// What the user changed per column (index = the CSV column). name / type stay unset until the user picks one.
type ColumnEdit = { name?: string; type?: ImportFieldType; included: boolean };
type OpenMenu =
  | { kind: 'field'; column: number; at: { top: number; left: number } }
  | { kind: 'fields'; at: { bottom: number; left: number } }
  | { kind: 'settings'; at: { top: number; right: number } };

export function CsvImportPreview({
  preview,
  baseName,
  error,
  onImport,
  onStop,
}: {
  preview: ImportPreview;
  baseName: string;
  error: string | null; // the import failed
  onImport: (choice: ImportChoice) => void;
  onStop: () => void; // "Stop importing": close everything, nothing is imported
}) {
  const titleId = useId();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const anchorRef = useRef<HTMLElement | null>(null); // the button / header whose menu is open
  const menuAtPress = useRef(false); // was a menu open when the dim page was pressed?
  const [confirming, setConfirming] = useState(false);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [edits, setEdits] = useState<ColumnEdit[]>(() => preview.columns.map(() => ({ included: true })));
  const [primary, setPrimary] = useState(0);
  const [autoTypes, setAutoTypes] = useState(true);
  const [useHeaderRow, setUseHeaderRow] = useState(true);
  const closeMenu = useCallback(() => setMenu(null), []);

  // Each column as it stands now: name, the types it may take, and its type (the user's pick if it still fits,
  // else the API's guess; Long text for all when auto-select is off). The primary field can't be a checkbox.
  const columns = preview.columns.map((c, i) => {
    const edit = edits[i];
    const isPrimary = i === primary;
    const allowed = (useHeaderRow ? c.allowed : c.headerlessAllowed).filter((t) => !(isPrimary && t === 'checkbox'));
    const guess = autoTypes ? (useHeaderRow ? c.type : c.headerlessType) : 'multilineText';
    const type = edit.type && allowed.includes(edit.type) ? edit.type : allowed.includes(guess) ? guess : 'multilineText';
    const name = edit.name ?? (useHeaderRow ? c.name : `Field ${i + 1}`);
    return { column: i, name, type, allowed, isPrimary, included: edit.included || isPrimary };
  });
  // The primary field comes first (ours for "Use as primary field": the capture never clicked it), then file order
  const ordered = [columns[primary], ...columns.filter((c) => !c.isPrimary)];
  const shown = ordered.filter((c) => c.included);
  const rows = useHeaderRow ? preview.rows : [preview.columns.map((c) => c.header), ...preview.rows];
  const allIncluded = columns.every((c) => c.included);

  // airtable.com puts focus on the "something looks wrong." link when the preview opens
  useEffect(() => {
    linkRef.current?.focus();
  }, []);

  // Esc = the same as Cancel (ours). An open menu or the question handles Esc itself.
  useEffect(() => {
    if (confirming || menu) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setConfirming(true);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirming, menu]);

  function edit(column: number, change: Partial<ColumnEdit>) {
    setEdits((old) => old.map((e, i) => (i === column ? { ...e, ...change } : e)));
  }

  // One menu at a time; pressing the same button again closes it
  function toggle(el: HTMLElement, next: () => OpenMenu, same: (m: OpenMenu) => boolean) {
    if (menu && same(menu)) return setMenu(null);
    anchorRef.current = el;
    setMenu(next());
  }

  function keepImporting() {
    setConfirming(false);
    cancelRef.current?.focus(); // ours: back on the button that asked
  }

  const fieldMenu = menu?.kind === 'field' ? columns[menu.column] : null;

  return createPortal(
    <>
      {/* A click on the dim page asks before throwing the upload away (seen on airtable.com). A click that only
          closed an open menu doesn't ask (ours). */}
      <div
        className="create-dialog__backdrop"
        onPointerDown={() => {
          menuAtPress.current = menu !== null;
        }}
        onClick={() => {
          if (!menuAtPress.current) setConfirming(true);
        }}
      />
      <div className="create-dialog__layer">
        <div className="csv-preview" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <header className="csv-preview__head">
            <h2 className="csv-preview__title" id={titleId}>
              Create a new table in {baseName}
            </h2>
            <p className="csv-preview__sub">
              Here&apos;s the data you&apos;re importing—check to make sure it&apos;s right or let us know if{' '}
              <a ref={linkRef} className="csv-preview__link" href="#" onClick={(e) => e.preventDefault()}>
                something looks wrong.
              </a>
            </p>
          </header>

          <div className="csv-preview__body">
            <div className="csv-preview__grid">
              <div className="csv-preview__scroll">
                <div className="csv-preview__table" role="table" aria-label="Import preview">
                  <div className="csv-preview__row csv-preview__row--head" role="row">
                    {shown.map((c) => (
                      <div
                        key={c.column}
                        className="csv-preview__th"
                        role="columnheader"
                        tabIndex={0}
                        aria-haspopup="dialog"
                        aria-label={`${c.name} column header (${TYPE_LABEL[c.type]} field)`}
                        onClick={(e) => {
                          const r = e.currentTarget.getBoundingClientRect();
                          toggle(
                            e.currentTarget,
                            () => ({ kind: 'field', column: c.column, at: { top: r.bottom, left: r.left } }),
                            (m) => m.kind === 'field' && m.column === c.column,
                          );
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.currentTarget.click();
                          }
                        }}
                      >
                        <AppIcon name={FIELD_ICON[c.type]} size={16} className="csv-preview__th-icon" />
                        <span className="csv-preview__th-name">{c.name}</span>
                        <span className="csv-preview__th-menu" aria-hidden="true">
                          <AppIcon name="ChevronDown" size={16} />
                        </span>
                      </div>
                    ))}
                  </div>
                  {rows.map((row, r) => (
                    <div key={r} className="csv-preview__row" role="row">
                      {shown.map((c) => (
                        <PreviewCell key={c.column} type={c.type} raw={row[c.column] ?? ''} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="csv-preview__tools">
              {/* With a column left out the button shows only its icons (seen on airtable.com) */}
              <button
                type="button"
                className="csv-btn"
                aria-label="All Fields"
                aria-expanded={menu?.kind === 'fields'}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  toggle(
                    e.currentTarget,
                    () => ({ kind: 'fields', at: { bottom: window.innerHeight - r.top + 8, left: r.left } }),
                    (m) => m.kind === 'fields',
                  );
                }}
              >
                <AppIcon name="Multiselect" size={16} />
                {allIncluded && <span>All Fields</span>}
                <AppIcon name="ChevronDown" size={16} />
              </button>
              <button
                type="button"
                className="csv-btn"
                aria-expanded={menu?.kind === 'settings'}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  toggle(
                    e.currentTarget,
                    () => ({ kind: 'settings', at: { top: r.bottom + 8, right: window.innerWidth - r.right } }),
                    (m) => m.kind === 'settings',
                  );
                }}
              >
                <AppIcon name="Cog" size={16} />
                <span>Other settings</span>
                <AppIcon name="ChevronDown" size={16} />
              </button>
            </div>

            <div className="csv-preview__foot">
              {error && <p className="csv-preview__error">{error}</p>}
              <button ref={cancelRef} type="button" className="csv-btn" onClick={() => setConfirming(true)}>
                <span>Cancel</span>
              </button>
              <button
                type="button"
                className="csv-btn csv-btn--blue"
                onClick={() =>
                  onImport({
                    useHeaderRow,
                    fields: shown.map((c) => ({ column: c.column, name: c.name, type: c.type })),
                  })
                }
              >
                <span>Import</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {fieldMenu && menu?.kind === 'field' && (
        <CsvImportFieldMenu
          key={fieldMenu.column} // another column = a fresh menu (its filter and tooltip start empty)
          at={menu.at}
          anchorRef={anchorRef}
          column={fieldMenu}
          onRename={(name) => edit(fieldMenu.column, { name })}
          onType={(type) => edit(fieldMenu.column, { type })}
          onMakePrimary={() => {
            setPrimary(fieldMenu.column);
            setMenu(null);
          }}
          onClose={closeMenu}
        />
      )}
      {menu?.kind === 'fields' && (
        <ImportFieldsMenu
          at={menu.at}
          anchorRef={anchorRef}
          fields={ordered}
          onToggle={(column) => edit(column, { included: !edits[column].included })}
          // Everything ticked → untick all but the primary field; otherwise tick everything (ours: not tried)
          onToggleAll={() => setEdits((old) => old.map((e) => ({ ...e, included: !allIncluded })))}
          onClose={closeMenu}
        />
      )}
      {menu?.kind === 'settings' && (
        <ImportSettingsMenu
          at={menu.at}
          anchorRef={anchorRef}
          autoTypes={autoTypes}
          useHeaderRow={useHeaderRow}
          onAutoTypes={setAutoTypes}
          onUseHeaderRow={setUseHeaderRow}
          onClose={closeMenu}
        />
      )}
      {confirming && <StopImporting onCancel={keepImporting} onStop={onStop} />}
    </>,
    document.querySelector('.app') ?? document.body,
  );
}

// One preview cell, drawn the way the new table will show it. The values are still the file's text: the server
// turns them into numbers / ticks / dates only when it imports.
function PreviewCell({ type, raw }: { type: ImportFieldType; raw: string }) {
  const value = raw.trim();
  switch (type) {
    case 'checkbox':
      return (
        <div className="csv-preview__td csv-preview__td--checkbox" role="cell">
          {CHECKED.has(value.toLowerCase()) && <AppIcon name="CheckBold" size={16} />}
        </div>
      );
    case 'number':
      return (
        <div className="csv-preview__td csv-preview__td--number" role="cell">
          {value}
        </div>
      );
    case 'date':
      return (
        <div className="csv-preview__td csv-preview__td--date" role="cell">
          {value}
        </div>
      );
    default:
      // Text keeps its own text; a line break shows as a space here (one line per cell, like airtable.com)
      return (
        <div className="csv-preview__td" role="cell">
          {raw}
        </div>
      );
  }
}

// "Are you sure you want to stop importing?" Its Cancel has focus when it opens (seen on airtable.com).
function StopImporting({ onCancel, onStop }: { onCancel: () => void; onStop: () => void }) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  // Esc closes only this question (ours)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <>
      <div className="csv-stop__backdrop" onClick={onCancel} />
      <div className="csv-stop__layer">
        <div className="csv-stop" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
          <h3 className="csv-stop__title" id={titleId}>
            Are you sure you want to stop importing?
          </h3>
          <p className="csv-stop__text">Your data will not be imported to Airtable.</p>
          <div className="csv-stop__foot">
            <button ref={cancelRef} type="button" className="csv-btn csv-btn--white" onClick={onCancel}>
              <span>Cancel</span>
            </button>
            <button type="button" className="csv-btn csv-btn--blue" onClick={onStop}>
              <span>Stop importing</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}