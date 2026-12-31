'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecordRow, Collaborator } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { ExpandedRecord } from '@/components/record/ExpandedRecord';
import { FieldEditor } from '@/components/record/ExpandedRecordFieldEditors';
import { RecordMenu } from '@/components/grid/RecordMenu';
import { InviteUserDialog } from '@/components/cell-editors/InviteUserDialog';
import { AttachmentDialog } from '@/components/cell-editors/AttachmentDialog';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  useAddChoice,
  useAddRecord,
  useCollaborators,
  useDeleteRecords,
  useUpdateCell,
  type AddRecordInput,
} from '@/lib/records/useRecords';
import {
  GUTTER,
  INDENT,
  type Line,
  useListLinesPagesAndColumnWidths,
} from './useListLinesPagesAndColumnWidths';
import { ListValue, GroupHeader, FabMenu } from './ListCellValueGroupHeaderAndMenus';

// Lesson 51: the List view (measured, scratchpad base35/ + base36/). The same records as the grid (pages of 100,
// the view's sort, filter and groups, all from the server) drawn as a list instead of a spreadsheet:
// - a header line with the shown fields' names (11px grey), each column resizable (its right edge; saved per view,
//   the grid's column-width route);
// - rows 38 tall with a thin line under each. Hovering a row: a grey background, the checkbox on the left, the
//   primary cell becomes a box with "Open >" after it, the other cells become boxes too;
// - a click on a cell edits it in place (the record window's own editors, so every field type works the same way);
//   "Open >" (or a click on the row beside the cells) opens the record window;
// - "+ Add record" under the last row (and under each group), plus the round blue + at the bottom right;
// - grouped: each group gets a header (the field's name, ⌄ to collapse, the value, the count, ⋯) and its own
//   header line, indented 20px a level, with a thin line down the left.
// Only the lines on screen are in the DOM (TanStack Virtual), like the grid: 100k rows scroll the same way.

const EMPTY_PEOPLE: Collaborator[] = [];

export function ListView({ tableId, viewId }: { tableId: string; viewId: string }) {
  const list = useListLinesPagesAndColumnWidths(tableId, viewId);
  const { table, recordQuery, queryReady, fields, primary, scrollRef, firstPage, total, collapse, depth } = list;
  const { lines, rowLine, virtualizer, items, recordAt, widthOf, startResize } = list;

  // ---- editing, adding, the record window ----
  const updateCell = useUpdateCell(tableId, recordQuery);
  const addChoice = useAddChoice(tableId);
  const addRecord = useAddRecord(tableId, recordQuery);
  const deleteRecords = useDeleteRecords(tableId);
  const people = useCollaborators(tableId).data ?? EMPTY_PEOPLE;
  // The cell being edited: its record + field. One at a time; a click elsewhere closes it (its box saves on blur).
  const [editing, setEditing] = useState<{ recordId: string; fieldId: string } | null>(null);
  const [expanded, setExpanded] = useState<{ index: number; record?: RecordRow } | null>(null);
  const [menu, setMenu] = useState<{ index: number; record: RecordRow; left: number; top: number } | null>(null);
  const menuAnchor = useRef<HTMLElement | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set()); // ours: the checkboxes only tick
  const [invite, setInvite] = useState(false);
  const [attachTo, setAttachTo] = useState<{ recordId: string; fieldId: string } | null>(null);
  const [fabMenu, setFabMenu] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  // After an add: the new record to scroll to and edit, once the pages have it
  const [pending, setPending] = useState<{ index: number } | null>(null);

  const save = useCallback(
    (recordId: string, fieldId: string, value: unknown) => updateCell.mutate({ recordId, fieldId, value }),
    [updateCell],
  );

  function add(cells?: Record<string, unknown>, near?: AddRecordInput['near'], after?: (index: number | null) => void) {
    addRecord.mutate(
      { cells, near },
      {
        onSuccess: ({ index }) => {
          if (index !== null) setPending({ index });
          after?.(index);
        },
      },
    );
  }

  // The new row: scroll to it, then its primary cell opens for typing (like the grid's + row) once it is loaded
  useEffect(() => {
    if (!pending) return;
    const line = rowLine[pending.index] ?? -1;
    if (line >= 0) virtualizer.scrollToIndex(line, { align: 'auto' });
    const record = recordAt(pending.index);
    if (record && primary) {
      setEditing({ recordId: record.id, fieldId: primary.id });
      setPending(null);
    }
  }, [pending, rowLine, virtualizer, recordAt, primary]);

  // Closing an editor = a press anywhere outside it (its own popups excepted). Its box blurs first, so it saves.
  useEffect(() => {
    if (!editing) return;
    function onDown(e: PointerEvent) {
      const t = e.target as Element;
      if (t.closest?.('.list-cell.is-editing, .select-editor, .choice-popover, .date-editor, .date-picker, .time-list, .user-popover, .multi-editor, .mention-pop, .invite'))
        return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest('.list-cell.is-editing')) active.blur();
      setEditing(null);
    }
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [editing]);

  const width = fields.reduce((sum, f) => sum + widthOf(f.id), 0);

  function renderCols(level: number) {
    return (
      <div className="list-cols" role="row" style={{ '--left': `${GUTTER + level * INDENT}px` } as React.CSSProperties}>
        {fields.map((f) => (
          <div key={f.id} role="columnheader" className="list-cols__cell" style={{ width: widthOf(f.id) }}>
            <span className="list-cols__name" title={f.name}>
              {f.name}
            </span>
            <span
              role="separator"
              aria-label={`Resize column ${f.name}`}
              className="list-cols__resize"
              onPointerDown={(e) => startResize(e, f.id)}
            >
              <span className="list-cols__bar" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  function renderRow(index: number, level: number) {
    const record = recordAt(index);
    const left = GUTTER + level * INDENT;
    if (!record) {
      return (
        <div className="list-row is-loading" style={{ paddingLeft: left }} aria-busy="true">
          <Skeleton width={Math.min(width, 320)} height={14} />
        </div>
      );
    }
    const isTicked = ticked.has(record.id);
    return (
      <div
        className={`list-row${isTicked ? ' is-ticked' : ''}${editing?.recordId === record.id ? ' is-editing' : ''}`}
        role="row"
        data-record-id={record.id}
        style={{ '--left': `${left}px` } as React.CSSProperties} // where its line starts
        onClick={(e) => {
          // a click on the row beside the cells opens the record (ours: the row is "clickable" on airtable.com)
          if (e.target === e.currentTarget) setExpanded({ index, record });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          menuAnchor.current = e.currentTarget;
          setMenu({ index, record, left: e.clientX, top: e.clientY });
        }}
      >
        <div className="list-row__gutter" style={{ marginRight: level * INDENT }} role="gridcell">
          <button
            type="button"
            role="checkbox"
            aria-checked={isTicked}
            aria-label="Select record"
            className="list-row__check"
            onClick={() =>
              setTicked((old) => {
                const next = new Set(old);
                if (next.has(record.id)) next.delete(record.id);
                else next.add(record.id);
                return next;
              })
            }
          >
            {isTicked && <AppIcon name="CheckBold" size={9} />}
          </button>
        </div>
        {fields.map((f) => {
          const on = editing?.recordId === record.id && editing.fieldId === f.id;
          const value = f.type === 'createdTime' ? record.createdAt : (record.cells[f.id] ?? null);
          return (
            <div
              key={f.id}
              role={f.isPrimary ? 'rowheader' : 'gridcell'}
              className={`list-cell list-cell--${f.type}${f.isPrimary ? ' is-primary' : ''}${on ? ' is-editing' : ''}`}
              style={{ width: widthOf(f.id) }}
              onClick={() => {
                if (on) return;
                if (f.type === 'checkbox') return save(record.id, f.id, value === true ? null : true);
                if (f.type === 'aiText' || f.type === 'createdTime') return; // nothing to edit
                setEditing({ recordId: record.id, fieldId: f.id });
              }}
            >
              {on ? (
                <FieldEditor
                  tableId={tableId}
                  field={f}
                  record={record}
                  people={people}
                  open
                  autoFocus
                  onOpen={() => {}}
                  onClose={() => setEditing(null)}
                  onSave={(next) => save(record.id, f.id, next)}
                  onAddChoice={(name) => addChoice.mutate({ recordId: record.id, fieldId: f.id, name })}
                  onAttach={() => setAttachTo({ recordId: record.id, fieldId: f.id })}
                  onInvite={() => setInvite(true)}
                />
              ) : (
                <ListValue tableId={tableId} field={f} value={value} />
              )}
              {f.isPrimary && !on && (
                <button
                  type="button"
                  className="list-row__open"
                  aria-label="Open detail view"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded({ index, record });
                  }}
                >
                  Open
                  <AppIcon name="ChevronRight" size={16} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  function renderLine(line: Line) {
    switch (line.kind) {
      case 'cols':
        return renderCols(line.level);
      case 'row':
        return renderRow(line.index, line.level);
      case 'add':
        return (
          <div className="list-add-line" style={{ paddingLeft: GUTTER + line.level * INDENT - 8 }}>
            <button type="button" className="list-add" onClick={() => add(line.cells)}>
              <AppIcon name="Plus" size={16} />
              Add record
            </button>
          </div>
        );
      case 'head':
        return (
          <GroupHeader
            tableId={tableId}
            head={line.head}
            field={table?.fields.find((f) => f.id === line.head.fieldId)}
            onToggle={() => collapse.toggle(line.head.key)}
            onExpandAll={collapse.expandAll}
            onCollapseAll={collapse.collapseAll}
          />
        );
    }
  }

  const loading = !firstPage.data && (firstPage.isPending || !queryReady);

  return (
    <div className="list-wrap">
      <div ref={scrollRef} className="list-scroll light-scrollbar" role="treegrid" aria-label="grid">
        {loading ? (
          <div className="list-loading" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="list-row is-loading" style={{ paddingLeft: GUTTER }}>
                <Skeleton width={320} height={14} />
              </div>
            ))}
          </div>
        ) : (
          <div className="list-inner" style={{ height: virtualizer.getTotalSize(), minWidth: GUTTER + width + 64 }}>
            {items.map((item) => {
              const line = lines[item.index];
              if (!line) return null;
              const grouped = depth > 0 && line.kind !== 'head';
              return (
                <div
                  key={item.key}
                  className={`list-line list-line--${line.kind}`}
                  style={{ transform: `translateY(${item.start}px)`, height: item.size }}
                >
                  {/* grouped: the thin line down the left of a group's rows (measured "levels-group-inner-branch") */}
                  {grouped && <span className="list-branch" style={{ width: 48.7 + (depth - 1) * INDENT }} />}
                  {renderLine(line)}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* The round blue + (measured: 48, 24 from the bottom-right corner) and its one-item menu above it */}
      <button
        ref={fabRef}
        type="button"
        className="list-fab"
        aria-label="Add record"
        aria-haspopup="true"
        aria-expanded={fabMenu}
        onClick={() => setFabMenu((open) => !open)}
      >
        <AppIcon name="Plus" size={24} />
      </button>
      {fabMenu && (
        <FabMenu
          anchorRef={fabRef}
          onClose={() => setFabMenu(false)}
          onAdd={() => {
            setFabMenu(false);
            add();
          }}
        />
      )}

      {expanded && (
        <ExpandedRecord
          key={expanded.index}
          tableId={tableId}
          query={recordQuery}
          index={expanded.index}
          total={total}
          start={expanded.record}
          fields={fields}
          people={people}
          onMove={(index) => setExpanded({ index })}
          onSave={save}
          onDelete={(recordId) => {
            setExpanded(null);
            deleteRecords.mutate([recordId]);
          }}
          onDuplicate={(recordId) =>
            add(undefined, { recordId, side: 'below', duplicate: true }, (index) =>
              setExpanded(index === null ? null : { index }),
            )
          }
          onAttach={(recordId, fieldId) => setAttachTo({ recordId, fieldId })}
          onInvite={() => setInvite(true)}
          onClose={() => setExpanded(null)}
        />
      )}
      {menu && (
        <RecordMenu
          variant="list"
          at={{ left: menu.left, top: menu.top }}
          anchorRef={menuAnchor}
          onClose={() => setMenu(null)}
          onDelete={() => deleteRecords.mutate([menu.record.id])}
          onExpand={() => setExpanded({ index: menu.index, record: menu.record })}
          onInsert={(how) => {
            // the list's menu only has Duplicate: a copy right under it, not opened for typing
            if (how === 'duplicate') add(undefined, { recordId: menu.record.id, side: 'below', duplicate: true });
          }}
        />
      )}
      {invite && <InviteUserDialog tableId={tableId} onClose={() => setInvite(false)} />}
      {attachTo && (
        <AttachmentDialog
          tableId={tableId}
          recordId={attachTo.recordId}
          fieldId={attachTo.fieldId}
          onClose={() => setAttachTo(null)}
        />
      )}
    </div>
  );
}
