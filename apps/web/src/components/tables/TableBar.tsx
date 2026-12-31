'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTableNav } from '@/lib/tables/useTableNav';
import { type BaseDetail, GENERATE_MAX } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { Skeleton } from '@/components/ui/Skeleton';
import { TableMenu } from './TableMenu';
import { AddTableMenu } from './AddTableMenu';
import { TableListPopover } from './TableListPopover';
import { TableNamePopover } from './TableNamePopover';
import { TableDuplicateDialog } from './TableDuplicateDialog';
import { BaseDeletePopover } from '@/components/home/BaseDeletePopover';
import { CsvImportDialog } from '@/components/csv-import/CsvImportDialog';
import { useCreateTable } from '@/lib/tables/useCreateTable';
import { useDuplicateTable } from '@/lib/tables/useDuplicateTable';
import { useDeleteTable } from '@/lib/tables/useDeleteTable';
import { useGenerateRecords } from '@/lib/records/useRecords';
import type { ImportFileKind } from '@/lib/tables/useCsvImport';

type At = { top: number; left: number };

// 8px under a button, left edges lined up: where airtable.com opens every popup of this bar
function below(el: HTMLElement): At {
  const r = el.getBoundingClientRect();
  return { top: r.bottom + 8, left: r.left };
}

// The table tabs under the top bar (lesson 29). A 32px bar in a light tint of the base colour:
// tabs (the open one white, with a ⌄ menu), "Search all tables" ⌄, "+ Add or import", and Tools on the right
// (decorative). The open table comes from the URL /base/{baseId}/{tableId}: useParams reads it here because
// this bar lives in the layout, above the page that owns tableId.
export function TableBar({ baseId, base }: { baseId: string; base: BaseDetail | undefined }) {
  const router = useRouter();
  const { tableId, show } = useTableNav(); // lesson 46d: the clicked table, even before the URL changes
  const tables = base?.tables;

  // Which popup is open (null = closed) and where. Only one at a time: opening one closes the others.
  const [menuAt, setMenuAt] = useState<At | null>(null); // the open tab's ⌄ menu
  const [addAt, setAddAt] = useState<At | null>(null); // + Add or import
  const [listAt, setListAt] = useState<At | null>(null); // Search all tables
  const [renamingId, setRenamingId] = useState<string | null>(null); // the name popover's table
  const [duplicating, setDuplicating] = useState(false); // the Duplicate dialog (for the open table)
  const [deleteAt, setDeleteAt] = useState<At | null>(null); // the delete confirm popover (for the open table)
  // the import window (lesson 33c): which kind of file it takes, or null = closed
  const [importing, setImporting] = useState<ImportFileKind | null>(null);

  const optionsRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  // useCallback: the popups' usePopup effects depend on onClose, so it must keep the same identity
  const closeMenu = useCallback(() => setMenuAt(null), []);
  const closeAdd = useCallback(() => setAddAt(null), []);
  const closeList = useCallback(() => setListAt(null), []);
  const closeRename = useCallback(() => setRenamingId(null), []);
  const closeDuplicate = useCallback(() => setDuplicating(false), []);
  const closeImport = useCallback(() => setImporting(null), []);
  // Esc / Cancel / click outside the delete popover: focus goes back to ⌄ (like the base ⋯ popover, lesson 24)
  const cancelDelete = useCallback(() => {
    setDeleteAt(null);
    optionsRef.current?.focus();
  }, []);

  function closeAll() {
    setMenuAt(null);
    setAddAt(null);
    setListAt(null);
    setRenamingId(null);
    setDuplicating(false);
    setDeleteAt(null);
    setImporting(null);
  }

  // Ctrl+J (⌘J on a Mac) opens or closes the all-tables list from anywhere on the page, like airtable.com
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'j') return;
      e.preventDefault(); // Ctrl+J opens the browser's downloads otherwise
      const button = listRef.current;
      if (!button) return;
      setListAt((open) => (open ? null : below(button)));
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // Every hook runs on every render, BEFORE the loading return below (React's "rules of hooks": it matches hooks
  // by call order, so a hook that only runs once the base has loaded would crash the page)
  const createTable = useCreateTable(baseId);
  const duplicateTable = useDuplicateTable(baseId);
  const deleteTable = useDeleteTable(baseId);
  const generateRows = useGenerateRecords(tableId); // lesson 33: the ⌄ menu only opens on the open table's tab

  // Start from scratch / Add table: the server makes "Table N", then we open it and its name popover
  function addTable() {
    createTable.mutate(undefined, {
      onSuccess: (table) => {
        router.push(`/base/${baseId}/${table.id}`);
        setRenamingId(table.id);
      },
    });
  }

  // Loading: a grey bar with one placeholder tab (ours: airtable.com's loading state was not captured)
  if (!base || !tables) {
    return (
      <div className="table-bar table-bar--loading" aria-busy="true">
        <div className="table-bar__skeleton">
          <Skeleton width={56} height={12} />
        </div>
      </div>
    );
  }

  // Duplicate table: the server copies it ("{name} copy", records if the switch was on), then we open the copy
  function duplicate(records: boolean) {
    if (!tableId) return;
    duplicateTable.mutate(
      { id: tableId, records },
      {
        onSuccess: (table) => {
          setDuplicating(false);
          router.push(`/base/${baseId}/${table.id}`);
        },
      },
    );
  }

  // Delete table: the confirm popover opens 8px under the open tab, left edges lined up (ours: its exact place on
  // airtable.com was not measured). Delete → the tab goes at once (optimistic) and TableGate opens the first table.
  function openDelete() {
    const tab = optionsRef.current?.closest<HTMLElement>('.table-tab');
    if (tab) setDeleteAt(below(tab));
  }

  const renaming = tables.find((t) => t.id === renamingId);
  const openTable = tables.find((t) => t.id === tableId); // the table the ⌄ menu acts on

  return (
    <div className={`table-bar table-bar--${base.color}`}>
      <div className="table-bar__left">
        <nav className="table-bar__nav" aria-label="Tables">
          <div className="table-bar__tabs" role="tablist">
            {tables.map((t) => {
              const active = t.id === tableId;
              return (
                <div key={t.id} data-table-id={t.id} className={`table-tab${active ? ' is-active' : ''}`}>
                  <Link
                    href={`/base/${baseId}/${t.id}/${t.views[0]?.id ?? ''}`}
                    role="tab"
                    aria-selected={active}
                    className="table-tab__link"
                    onClick={(e) => {
                      // Ctrl / Shift / middle click = a new tab or window: leave it to the browser
                      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      if (!active && t.views[0]) show(t.id, t.views[0].id); // lesson 46d: swap at once
                    }}
                    onDoubleClick={() => {
                      closeAll();
                      setRenamingId(t.id);
                    }}
                  >
                    <span className="table-tab__name">{t.name}</span>
                  </Link>
                  {/* Only the open tab has ⌄. A sibling of the link, not inside it: a button inside a link is
                      invalid HTML (a click would mean two things). */}
                  {active && (
                    <button
                      ref={optionsRef}
                      type="button"
                      className="table-tab__options"
                      aria-label={`${t.name} table options`}
                      aria-haspopup="menu"
                      aria-expanded={menuAt !== null}
                      onClick={(e) => {
                        const open = menuAt !== null;
                        closeAll();
                        if (!open) setMenuAt(below(e.currentTarget));
                      }}
                    >
                      <AppIcon name="ChevronDown" size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        <button
          ref={listRef}
          type="button"
          className="table-bar__all has-tip"
          aria-label="Search all tables"
          aria-haspopup="dialog"
          aria-expanded={listAt !== null}
          onClick={(e) => {
            const open = listAt !== null;
            closeAll();
            if (!open) setListAt(below(e.currentTarget));
          }}
        >
          <AppIcon name="ChevronDown" size={16} />
          <span className="rail-tip rail-tip--below table-bar__tip" aria-hidden="true">
            All tables
            <span className="table-bar__keys">
              <kbd>CTRL</kbd>
              <kbd>J</kbd>
            </span>
          </span>
        </button>

        <button
          ref={addRef}
          type="button"
          className="table-bar__add"
          aria-label="Add or import table"
          aria-haspopup="true"
          aria-expanded={addAt !== null}
          onClick={(e) => {
            const open = addAt !== null;
            closeAll();
            if (!open) setAddAt(below(e.currentTarget));
          }}
        >
          <AppIcon name="Plus" size={16} />
          {/* From 4 tables on, airtable.com shows only the + (seen by the user; the screen reader keeps the
              aria-label "Add or import table") */}
          {tables.length < 4 && <span className="table-bar__add-label">Add or import</span>}
        </button>
      </div>

      <button type="button" className="table-bar__tools">
        <span>Tools</span>
        <AppIcon name="ChevronDown" size={16} />
      </button>

      {menuAt && (
        <TableMenu
          at={menuAt}
          anchorRef={optionsRef}
          onlyTable={tables.length === 1}
          onClose={closeMenu}
          onRename={() => tableId && setRenamingId(tableId)}
          onDuplicate={() => setDuplicating(true)}
          onDelete={openDelete}
          onGenerate={() => generateRows.mutate(GENERATE_MAX)}
        />
      )}
      {addAt && (
        <AddTableMenu
          at={addAt}
          anchorRef={addRef}
          onClose={closeAdd}
          onStartFromScratch={addTable}
          onImportFile={setImporting}
        />
      )}
      {listAt && (
        <TableListPopover
          at={listAt}
          anchorRef={listRef}
          baseId={baseId}
          tables={tables}
          activeId={tableId}
          onClose={closeList}
          onAddTable={addTable}
        />
      )}
      {renaming && <TableNamePopover key={renaming.id} baseId={baseId} table={renaming} onClose={closeRename} />}
      {duplicating && openTable && (
        <TableDuplicateDialog
          table={openTable}
          busy={duplicateTable.isPending}
          onClose={closeDuplicate}
          onDuplicate={duplicate}
        />
      )}
      {/* CSV / Excel import: when the new table is ready, open it (its tab was already added to the cache) */}
      {importing && (
        <CsvImportDialog
          kind={importing}
          baseId={baseId}
          baseName={base.name}
          tables={tables}
          onClose={closeImport}
          onImported={(newTableId) => {
            setImporting(null);
            router.push(`/base/${baseId}/${newTableId}`);
          }}
        />
      )}
      {deleteAt && openTable && (
        <BaseDeletePopover
          title="Are you sure you want to delete this table?"
          note="Recently deleted tables can be restored from trash."
          at={deleteAt}
          onCancel={cancelDelete}
          onConfirm={() => {
            setDeleteAt(null);
            deleteTable.mutate(openTable.id);
          }}
        />
      )}
    </div>
  );
}