'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  type FieldSummary,
  type RecordPage,
  type RecordRow,
  type Collaborator,
} from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { ExpandedRecord, FieldEditor } from './ExpandedRecord';
import { GridCell } from './GridCell';
import { RecordMenu } from './RecordMenu';
import { InviteUserDialog } from './InviteUserDialog';
import { AttachmentDialog } from './AttachmentDialog';
import { Skeleton } from './Skeleton';
import { usePopup } from '@/lib/usePopup';
import { useColumnWidths, useResizeColumn } from '@/lib/useColumnWidths';
import { useViewFields } from '@/lib/useViewColumns';
import { useActiveSorts } from '@/lib/useViewSorts';
import { useActiveFilters } from '@/lib/useViewFilters';
import { useActiveGroups, useCollapsedGroups, useGroupList } from '@/lib/useViewGroups';
import { buildGroupLayout, type GroupHead } from '@/lib/groupLayout';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  PAGE_SIZE,
  recordPageQuery,
  useAddChoice,
  useAddRecord,
  useCollaborators,
  useDeleteRecords,
  useUpdateCell,
  type AddRecordInput,
} from '@/lib/useRecords';
import { useTable } from '@/lib/useTable';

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

const ROW = 39; // a row: 38 + its 0.7 line (measured: rows 39 apart)
const COLS = 28.7; // the header line at the top: 24 + 4 under it + the line
const GROUP_COLS = 44.7; // a group's header line: 16 above it, then the same
const GROUP_HEAD = 70; // a group header: 16 + the field name (18) + the value row (30) + 6
const ADD = 34; // "+ Add record"
const TOP = 16; // the list's own padding above the first line
const GUTTER = 76; // 8 + the checkbox block (66) + 2: where the first column starts
const INDENT = 20; // each group level pushes the rows right (measured: 76 → 96)
const LIST_WIDTH = 160; // a column's width in a list until it is resized (measured: the primary 160; ours for the rest)
const OVERSCAN = 10;
const SETTLE_MS = 150;
const EMPTY_PEOPLE: Collaborator[] = [];

// The list's lines: the grid's group layout (lesson 48) turned into list sizes, with a header line under the top or
// under each innermost group header, and "+ Add record" after the last row (ungrouped) or each group.
type Line =
  | { kind: 'cols'; size: number; level: number }
  | { kind: 'head'; head: GroupHead; size: number }
  | { kind: 'row'; index: number; size: number; level: number }
  | { kind: 'add'; cells?: Record<string, unknown>; size: number; level: number };

const pageData = (results: { data?: RecordPage | null }[]) => results.map((r) => r.data);

export function ListView({ tableId, viewId }: { tableId: string; viewId: string }) {
  const { data: table } = useTable(tableId);
  const { param: sortOnly, ready: sortsReady } = useActiveSorts(table?.fields, viewId);
  const { groups, param: groupParam, ready: groupsReady } = useActiveGroups(table?.fields, viewId);
  const sort = groupParam && sortOnly ? `${groupParam},${sortOnly}` : groupParam || sortOnly;
  const { param: filter, ready: filtersReady } = useActiveFilters(table?.fields, viewId);
  const recordQuery = useMemo(() => ({ sort, filter }), [sort, filter]);
  const queryReady = sortsReady && filtersReady && groupsReady;
  const { visible: fields } = useViewFields(table?.fields, viewId);
  const primary = fields.find((f) => f.isPrimary);
  const scrollRef = useRef<HTMLDivElement>(null);

  const firstPage = useQuery({
    ...recordPageQuery(tableId, 0, recordQuery),
    enabled: queryReady,
    placeholderData: keepPreviousData,
  });
  const total = firstPage.data?.total ?? 0;
  const groupList = useGroupList(tableId, groupParam, filter, queryReady, firstPage.dataUpdatedAt);
  const collapse = useCollapsedGroups(viewId);
  const depth = groups.length;

  // The lines, and each record's line (to scroll to it)
  const { lines, rowLine } = useMemo(() => {
    const out: Line[] = [];
    if (!groupList || !depth) {
      out.push({ kind: 'cols', size: COLS, level: 0 });
      const rows = new Int32Array(total);
      for (let index = 0; index < total; index++) {
        rows[index] = out.length;
        out.push({ kind: 'row', index, size: ROW, level: 0 });
      }
      out.push({ kind: 'add', size: ADD, level: 0 });
      return { lines: out, rowLine: rows };
    }
    const layout = buildGroupLayout(groupList.groups, groups, total, ROW, collapse.state);
    const rows = new Int32Array(total).fill(-1);
    for (const line of layout.lines) {
      if (line.kind === 'head') {
        out.push({ kind: 'head', head: line, size: GROUP_HEAD });
        if (line.level === line.levels - 1 && !line.collapsed) {
          out.push({ kind: 'cols', size: GROUP_COLS, level: depth });
        }
      } else if (line.kind === 'row') {
        rows[line.index] = out.length;
        out.push({ kind: 'row', index: line.index, size: ROW, level: depth });
      } else if (line.kind === 'add') {
        out.push({ kind: 'add', cells: line.cells, size: ADD, level: depth });
      } // gaps: none in a list (measured: the next group header starts right under the last row)
    }
    return { lines: out, rowLine: rows };
  }, [groupList, depth, groups, total, collapse.state]);

  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => lines[i]?.size ?? ROW,
    overscan: OVERSCAN,
    paddingStart: TOP,
    paddingEnd: 96, // ours: room under the last line so the round + never covers it
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, lines]);

  // The pages under the drawn rows, fetched once the scroll has settled (the grid's way, lesson 33)
  const items = virtualizer.getVirtualItems();
  let firstIndex = 0;
  let lastIndex = -1;
  for (const item of items) {
    const line = lines[item.index];
    if (line?.kind !== 'row') continue;
    if (lastIndex < 0) firstIndex = line.index;
    lastIndex = line.index;
  }
  const pagesKey = lastIndex < 0 ? '' : `${Math.floor(firstIndex / PAGE_SIZE)}-${Math.floor(lastIndex / PAGE_SIZE)}`;
  const settledKey = useDebouncedValue(pagesKey, SETTLE_MS);
  const pages = useMemo(() => {
    if (!pagesKey) return [];
    const [from, to] = pagesKey.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }, [pagesKey]);
  const loaded = useQueries({
    queries: pages.map((page) => ({
      ...recordPageQuery(tableId, page, recordQuery),
      enabled: pagesKey === settledKey && queryReady,
    })),
    combine: pageData,
  });
  const recordAt = useMemo(() => {
    const byPage = new Map(pages.map((page, i) => [page, loaded[i]?.records]));
    return (index: number): RecordRow | undefined => byPage.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
  }, [pages, loaded]);

  // ---- column widths (per view, the grid's route) ----
  const { data: savedWidths } = useColumnWidths(viewId);
  const resizeColumn = useResizeColumn(viewId);
  const [draftWidth, setDraftWidth] = useState<{ fieldId: string; width: number } | null>(null);
  const widthOf = (fieldId: string) =>
    draftWidth?.fieldId === fieldId ? draftWidth.width : (savedWidths?.[fieldId] ?? LIST_WIDTH);
  function startResize(e: React.PointerEvent, fieldId: string) {
    e.preventDefault();
    const startX = e.clientX;
    const start = widthOf(fieldId);
    let width = start;
    const move = (ev: PointerEvent) => {
      width = Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, start + ev.clientX - startX)));
      setDraftWidth({ fieldId, width });
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.body.classList.remove('is-col-resizing');
      if (width !== start) resizeColumn.mutate({ fieldId, width }, { onSettled: () => setDraftWidth(null) });
      else setDraftWidth(null);
    };
    document.body.classList.add('is-col-resizing');
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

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

// A cell at rest: the grid's own cell content; empty = "–" (primary: "Blank…", measured)
function ListValue({ tableId, field, value }: { tableId: string; field: FieldSummary; value: unknown }) {
  const empty = value === null || value === '' || (Array.isArray(value) && value.length === 0);
  if (empty && field.type !== 'checkbox') {
    return <span className="list-cell__empty">{field.isPrimary ? 'Blank…' : '–'}</span>;
  }
  return (
    <div className="list-cell__value">
      <GridCell tableId={tableId} field={field} value={value} />
    </div>
  );
}

// A group's header (measured): the field's name small and grey, then ⌄ (collapse), the value 14px 600, the count,
// and a ⋯ that shows on hover (Collapse group / Expand all at this level / Collapse all at this level).
function GroupHeader({
  tableId,
  head,
  field,
  onToggle,
  onExpandAll,
  onCollapseAll,
}: {
  tableId: string;
  head: GroupHead;
  field: FieldSummary | undefined;
  onToggle: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}) {
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const empty = head.value === null || head.value === '' || (Array.isArray(head.value) && !head.value.length);
  return (
    <div className="list-group" role="row" aria-expanded={!head.collapsed} style={{ paddingLeft: 48 + head.level * INDENT }}>
      <div className="list-group__field">{field?.name}</div>
      <div className="list-group__line">
        <button
          type="button"
          className={head.collapsed ? 'list-group__toggle is-collapsed' : 'list-group__toggle'}
          aria-label={head.collapsed ? 'Expand' : 'Collapse'}
          onClick={onToggle}
        >
          <AppIcon name="ChevronDown" size={16} />
        </button>
        <div className="list-group__value">
          {empty || !field ? (
            <span className="list-group__empty">(Empty)</span>
          ) : (
            <GridCell tableId={tableId} field={field} value={head.value} />
          )}
        </div>
        <div className="list-group__count">{head.count.toLocaleString('en-US')}</div>
        <button
          ref={moreRef}
          type="button"
          className="list-group__more"
          aria-label="More options"
          aria-haspopup="true"
          aria-expanded={menuAt !== null}
          onClick={() => {
            if (menuAt) return setMenuAt(null);
            const r = moreRef.current!.getBoundingClientRect();
            setMenuAt({ top: r.bottom + 4, left: r.left - 200 });
          }}
        >
          <AppIcon name="Overflow" size={12} />
        </button>
      </div>
      {menuAt && (
        <GroupMenu
          at={menuAt}
          anchorRef={moreRef}
          collapsed={head.collapsed}
          onClose={() => setMenuAt(null)}
          onToggle={onToggle}
          onExpandAll={onExpandAll}
          onCollapseAll={onCollapseAll}
        />
      )}
    </div>
  );
}

// The group's ⋯ menu (measured: 240 wide, the .base-menu look). Ours: "at this level" acts on every group.
function GroupMenu({
  at,
  anchorRef,
  collapsed,
  onClose,
  onToggle,
  onExpandAll,
  onCollapseAll,
}: {
  at: { top: number; left: number };
  anchorRef: React.RefObject<HTMLElement | null>;
  collapsed: boolean;
  onClose: () => void;
  onToggle: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  usePopup({ popupRef: ref, anchorRef, onClose, itemSelector: '[role="menuitem"]' });
  const items = [
    { label: collapsed ? 'Expand group' : 'Collapse group', run: onToggle },
    { label: 'Expand all at this level', run: onExpandAll },
    { label: 'Collapse all at this level', run: onCollapseAll },
  ];
  return createPortal(
    <ul ref={ref} role="menu" aria-label="Group options" className="base-menu list-group-menu" style={at}>
      {items.map((item) => (
        <li key={item.label} role="none">
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="base-menu__item"
            onMouseEnter={(e) => e.currentTarget.focus()}
            onClick={() => {
              onClose();
              item.run();
            }}
          >
            <span className="table-menu__label">{item.label}</span>
          </button>
        </li>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}

// The round +'s menu (measured: role=menu 224 wide, padding 12, 8px above the button, right edges lined up)
function FabMenu({
  anchorRef,
  onClose,
  onAdd,
}: {
  anchorRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onAdd: () => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ bottom: number; right: number } | null>(null);
  usePopup({ popupRef: ref, anchorRef, onClose, itemSelector: '[role="menuitem"]' });
  useLayoutEffect(() => {
    const r = anchorRef.current?.getBoundingClientRect();
    if (r) setPos({ bottom: window.innerHeight - r.top + 8, right: window.innerWidth - r.right });
  }, [anchorRef]);
  useEffect(() => {
    if (pos) ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [pos]);
  if (!pos) return null;
  return createPortal(
    <ul ref={ref} role="menu" aria-label="Add record" className="base-menu list-fab-menu" style={pos}>
      <li role="none">
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="base-menu__item"
          onMouseEnter={(e) => e.currentTarget.focus()}
          onClick={onAdd}
        >
          <span className="table-menu__label">Add item in Level 1</span>
        </button>
      </li>
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}
