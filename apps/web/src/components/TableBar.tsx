'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import type { BaseDetail } from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { Skeleton } from './Skeleton';
import { TableMenu } from './TableMenu';
import { AddTableMenu } from './AddTableMenu';
import { TableListPopover } from './TableListPopover';
import { TableNamePopover } from './TableNamePopover';
import { useCreateTable } from '@/lib/useCreateTable';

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
  const { tableId } = useParams<{ tableId?: string }>();
  const tables = base?.tables;

  // Which popup is open (null = closed) and where. Only one at a time: opening one closes the others.
  const [menuAt, setMenuAt] = useState<At | null>(null); // the open tab's ⌄ menu
  const [addAt, setAddAt] = useState<At | null>(null); // + Add or import
  const [listAt, setListAt] = useState<At | null>(null); // Search all tables
  const [renamingId, setRenamingId] = useState<string | null>(null); // the name popover's table

  const optionsRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);

  // useCallback: the popups' usePopup effects depend on onClose, so it must keep the same identity
  const closeMenu = useCallback(() => setMenuAt(null), []);
  const closeAdd = useCallback(() => setAddAt(null), []);
  const closeList = useCallback(() => setListAt(null), []);
  const closeRename = useCallback(() => setRenamingId(null), []);

  function closeAll() {
    setMenuAt(null);
    setAddAt(null);
    setListAt(null);
    setRenamingId(null);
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

  // Start from scratch / Add table: the server makes "Table N", then we open it and its name popover
  const createTable = useCreateTable(baseId);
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

  const renaming = tables.find((t) => t.id === renamingId);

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
                    href={`/base/${baseId}/${t.id}`}
                    role="tab"
                    aria-selected={active}
                    className="table-tab__link"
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
          <span className="table-bar__add-label">Add or import</span>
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
        />
      )}
      {addAt && <AddTableMenu at={addAt} anchorRef={addRef} onClose={closeAdd} onStartFromScratch={addTable} />}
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
    </div>
  );
}