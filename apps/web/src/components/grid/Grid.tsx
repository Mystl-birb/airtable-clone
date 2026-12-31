'use client';

// The grid view (lessons 32-50). This file puts the parts together; the parts live next to it:
// - useGridRecordsColumnsAndFind: the record pages + TanStack Virtual, TanStack Table's columns, find-in-view matches
// - useGridSelectionFocusAndRowSlides: the selected cell / range / ticked rows / "Row filtered" row, focus + scrolling
//   to the selection, the row slide animations
// - useGridMouseKeyboardAndAddRecord: mouse presses on cells + saving, the keyboard shortcuts, adding records
// - GridHeaderRowsAndLineRenderers: the header row, a group's header row, drawing one line of the grid
// - GridRows: a record row, a skeleton row, the attachment cell bar, the "Row filtered" tag
// - GridMenusAndDialogs: the column header menus, the record menu, the record / invite / attachment windows
import { useMemo, useRef, useState } from 'react';
import { DEFAULT_COLUMN_WIDTH, type RecordRow } from '@airtable/contract';
import { AddFieldPopup } from '@/components/fields/AddFieldPopup';
import { AppIcon } from '@/components/ui/AppIcon';
import type { EditorExit } from '@/components/cell-editors/CellEditor';
import { useFreezeColumns, useViewFields } from '@/lib/views/useViewColumns';
import { useAddChoice, useCollaborators, useUploadAttachment } from '@/lib/records/useRecords';
import { useTable } from '@/lib/tables/useTable';
import { FindTextContext } from './GridCell';
import { FreezeDivider } from './FreezeDivider';
import {
  GridHeaderRow,
  renderGroupLine,
  renderRecordRow,
  type GridLineContext,
} from './GridHeaderRowsAndLineRenderers';
import { GridSkeletonRow, GridPoppedRowTag } from './GridRows';
import { GridRecordMenusAndDialogs, type RecordMenuState, useGridColumnHeaderMenus } from './GridMenusAndDialogs';
import {
  useGridRecordPagesAndScrolling,
  useGridTanstackTableColumns,
  useGridFindInViewMatches,
} from './useGridRecordsColumnsAndFind';
import {
  useGridCellSelection,
  useGridRowSlideAnimations,
  useGridFocusAndScrollToSelection,
} from './useGridSelectionFocusAndRowSlides';
import {
  useGridCellClicksAndSaving,
  handleGridKeyDown,
  useGridAddRecord,
  useGridHeaderHeightResize,
} from './useGridMouseKeyboardAndAddRecord';
import {
  ACTIONS_WIDTH,
  EDITOR_PARTS,
  EMPTY_PEOPLE,
  GHOST_TIP,
  POPPED,
  SKELETON_ROWS,
} from './gridConstantsAndTypes';

export function Grid({ tableId, viewId }: { tableId: string; viewId: string }) {
  const { data: table } = useTable(tableId);
  const scrollRef = useRef<HTMLDivElement>(null);
  // The row to bring into view after an add. An object, so adding twice to the same index still counts as new.
  const [scrollTarget, setScrollTarget] = useState<{ index: number } | null>(null);
  // Lesson 37b: the header row's height (drag any header's bottom edge; saved per view); the rows start under it
  const head = useGridHeaderHeightResize(viewId);
  const { headHeight } = head;
  const data = useGridRecordPagesAndScrolling({ tableId, viewId, tableFields: table?.fields, headHeight, scrollRef, scrollTarget });
  const { recordQuery, total, layout, toLine, virtualizer, items, recordAt, rowHeight } = data;

  // Lesson 45: only the view's shown fields, in the view's order, become columns
  const { visible: fields, frozenCount: savedFrozen } = useViewFields(table?.fields, viewId);
  const fieldsById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);
  const primaryId = fields.find((f) => f.isPrimary)?.id;
  // The columns in keyboard order: the left block (null), then the fields
  const navColumns = useMemo(() => [null, ...fields.map((f) => f.id)], [fields]);
  const sel = useGridCellSelection({ recordQuery, total, layout, toLine, navColumns });
  const { cursor, editing, popped } = sel;
  const cols = useGridTanstackTableColumns({
    tableId,
    viewId,
    fields,
    savedFrozen,
    recordAt,
    firstIndex: data.firstIndex,
    lastIndex: data.lastIndex,
    popped,
  });
  const { grid, rowsById, frozenLeft, frozenWidth } = cols;
  const find = useGridFindInViewMatches({
    tableId,
    viewId,
    fields,
    recordQuery,
    queryReady: data.queryReady,
    version: data.firstPage.dataUpdatedAt,
  });

  // The record menu (right-click), the record window (lesson 50), the invite and attachment windows (lesson 44b)
  const [menu, setMenu] = useState<RecordMenuState | null>(null);
  const menuAnchor = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState<{ index: number; record?: RecordRow } | null>(null);
  const [invite, setInvite] = useState(false);
  const [attachTo, setAttachTo] = useState<{ recordId: string; fieldId: string } | null>(null);
  const [addingField, setAddingField] = useState(false); // lesson 40: the Add-field popup
  const addFieldRef = useRef<HTMLButtonElement>(null);

  const cells = useGridCellClicksAndSaving({ tableId, recordQuery, selection: sel, recordAt, closeRecordMenu: () => setMenu(null) });
  const headerMenus = useGridColumnHeaderMenus({ tableId, viewId, groups: data.groups, onFieldDeleted: () => sel.moveTo(null) });
  const adder = useGridAddRecord({ tableId, recordQuery, primaryId, fieldsById, selection: sel, live: cells.live, setScrollTarget });
  const { addRow, add } = adder;
  const addChoice = useAddChoice(tableId); // lesson 42: "Add option" in a select cell
  const uploadAttachment = useUploadAttachment(tableId);
  const people = useCollaborators(tableId).data ?? EMPTY_PEOPLE;
  const freezeColumns = useFreezeColumns(viewId); // lesson 46c: the divider's drop
  const { autoScrolledAt } = useGridFocusAndScrollToSelection({ scrollRef, data, cols, selection: sel, find, live: cells.live });
  useGridRowSlideAnimations({
    scrollRef,
    rowHeight,
    headHeight,
    poppedId: popped?.record.id,
    poppedTop: () => data.rowTop(popped?.index ?? 0),
  });

  // A right-click on a cell: the record menu at the mouse. Inside a range / the ticked rows it acts on all of them.
  function openMenu(index: number, record: RecordRow, fieldId: string, e: React.MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest(EDITOR_PARTS)) return;
    e.preventDefault();
    menuAnchor.current = e.currentTarget;
    const at = { recordId: record.id, index, record, left: e.clientX, top: e.clientY };
    const { range } = sel;
    if (range && sel.inRange(index, fieldId)) {
      const count = range.bottom - range.top + 1;
      setMenu({ ...at, selection: count > 1 ? { count, ranges: [{ from: range.top, to: range.bottom }] } : null });
      return;
    }
    if (sel.checkedCount > 1 && sel.isChecked(index)) {
      sel.moveTo(null);
      setMenu({ ...at, selection: { count: sel.checkedCount, ranges: sel.checkedRanges() } });
      return;
    }
    sel.clearChecked(); // ours: like a click on a cell
    sel.moveTo({ index, fieldId });
    setMenu({ ...at, selection: null });
  }
  // Lesson 50: open row `index` in the expanded record. An open cell editor saves first; the "Row filtered" row
  // (index POPPED) opens at the place it had.
  function expand(index: number, record?: RecordRow) {
    sel.blurEditor();
    setMenu(null);
    setExpanded({ index: index === POPPED ? (popped?.index ?? 0) : index, record });
  }
  // The editor was closed by Enter / Tab: the selection moves on from the cell that was edited
  function closeEditor(exit: EditorExit) {
    sel.setEditing(null);
    if (cursor && exit) sel.moveTo(sel.step(cursor, exit));
  }

  function checkRow(index: number, shift: boolean) {
    setMenu(null);
    sel.checkRow(index, shift);
  }

  const loading = data.firstPage.isPending || !table;
  // what renderGroupLine / renderRecordRow read (gridLineRenderers.tsx)
  // Where the frozen part ends (its right line, the + row's left part, the summary bar's line, the divider): globals.css
  // reads it as var(--frozen-edge). 263 = 84 + 180 - 1 for only Name frozen at the default width.
  const frozenEdge = ACTIONS_WIDTH + (frozenWidth || DEFAULT_COLUMN_WIDTH) - 1;
  // The + row's right part spans the scrolling columns + 1 for the last right line, like airtable.com (901 = 5 x 180 + 1)
  const columnsWidth = grid.getTotalSize() - frozenWidth + 1;
  const lineContext: GridLineContext = {
    tableId,
    tableFields: table?.fields ?? [],
    fields,
    fieldsById,
    primaryId,
    people,
    columnsWidth,
    data,
    cols,
    sel,
    find,
    cells,
    addChoice,
    uploadAttachment,
    addRowInGroup: (cellValues) => addRow(primaryId ?? null, cellValues),
    openMenu,
    expand,
    closeEditor,
    checkRow,
    openInvite: () => setInvite(true),
    openAttachments: (recordId, fieldId) => setAttachTo({ recordId, fieldId }),
  };
  // Spacers: the height of the rows above and below the drawn ones (item.start counts the header's 32px)
  const topSpace = items.length ? items[0].start - headHeight : 0;
  const bottomSpace = items.length ? virtualizer.getTotalSize() - (items[items.length - 1].end - headHeight) : 0;
  // The skeleton's cells: the columns' widths, or 3 default ones before the fields have loaded
  const visibleColumns = grid.getVisibleLeafColumns();
  const skeletonWidths = visibleColumns.length
    ? visibleColumns.map((c) => c.getSize())
    : [DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH, DEFAULT_COLUMN_WIDTH];
  const skeleton = (key: React.Key, index?: number, number?: number) => (
    <GridSkeletonRow key={key} index={index} number={number} height={rowHeight} widths={skeletonWidths} frozen={cols.frozenCount} />
  );
  const { checkedCount, range } = sel;

  return (
    <FindTextContext value={find.findText}>
      <div
        className={headHeight > 32 ? 'grid-wrap is-tall-head' : 'grid-wrap'}
        style={
          {
            '--frozen-edge': `${frozenEdge}px`,
            '--head-height': `${headHeight}px`,
            '--head-lines': Math.max(1, Math.floor((headHeight - 12) / 19.5)), // name lines that fit (ours)
          } as React.CSSProperties
        }
      >
        <div
          ref={scrollRef}
          className={cols.resizingId ? 'grid is-resizing' : head.resizingHeader ? 'grid is-resizing-height' : 'grid'}
          role="grid"
          tabIndex={-1} // lesson 38: holds the keyboard focus while the selected row is still loading
          aria-label="Grid view"
          aria-rowcount={total + 1}
          aria-busy={loading}
          onKeyDown={(e) =>
            handleGridKeyDown(e, {
              scrollRef,
              selection: sel,
              navColumns,
              recordAt,
              fieldsById,
              expand,
              saveCell: cells.saveCell,
              edit: cells.edit,
              toggle: cells.toggle,
              openAttachments: (recordId, fieldId) => setAttachTo({ recordId, fieldId }),
              addRowAtEnd: (fieldId) => addRow(fieldId),
            })
          }
          onScroll={() => {
            adder.hideGhostTip();
            // ours: a scroll closes (and saves) an open editor, so its row can't scroll away with the edit in it.
            // Not the grid's own scroll to the selection (lesson 38: Shift+Enter opens an editor, then scrolls to it).
            const own = Date.now() - autoScrolledAt.current < 300;
            if (editing && !own && document.activeElement instanceof HTMLElement) document.activeElement.blur();
          }}
        >
          <div className="grid__inner">
            <GridHeaderRow
              grid={grid}
              loading={loading}
              allChecked={sel.allChecked}
              checkedCount={checkedCount}
              onCheckAll={() => {
                setMenu(null);
                sel.checkAll();
              }}
              primaryId={primaryId}
              fieldsById={fieldsById}
              frozenLeft={frozenLeft}
              lastFrozenId={cols.lastFrozenId}
              sortedIds={data.sortedIds}
              filteredIds={data.filteredIds}
              groupedIds={data.groupedIds}
              foundHeaders={find.foundHeaders}
              currentMatch={find.currentMatch}
              openFieldId={headerMenus.openFieldId}
              onFieldMenu={headerMenus.openFieldMenu}
              onCloseFieldMenu={headerMenus.closeFieldMenu}
              addingField={addingField}
              addFieldRef={addFieldRef}
              onToggleAddField={() => setAddingField((open) => !open)}
              onHeaderResize={head.startHeaderResize}
            />
            {loading ? (
              SKELETON_ROWS.map((i) => skeleton(i))
            ) : (
              <>
                <div style={{ height: topSpace }} />
                {items.map((item) => {
                  // lesson 48: grouped, a line can be a group header, a group's "+" row or the gap between groups
                  const line = layout?.lines[item.index];
                  if (line && line.kind !== 'row') return renderGroupLine(lineContext, line, item.key);
                  const index = line ? line.index : item.index;
                  const record = recordAt(index);
                  const row = record && rowsById[record.id];
                  return row ? renderRecordRow(lineContext, row, index, item.key, false, line?.number) : skeleton(item.key, index, line?.number);
                })}
                <div style={{ height: bottomSpace }} />
                {/* Lesson 47c: the "Row filtered" row, over the others, half a row above where it was (measured: -16
                    with 32px rows), never under the header, with its tag under it */}
                {popped && rowsById[popped.record.id] && (
                  <div
                    className="grid__popped"
                    style={{ top: Math.max(data.rowTop(popped.index) - rowHeight / 2, headHeight) }}
                  >
                    {renderRecordRow(lineContext, rowsById[popped.record.id], POPPED, 'popped', true)}
                    <GridPoppedRowTag />
                  </div>
                )}
                {/* lesson 48: grouped, each group has its own + row instead */}
                {!layout && (
                  <button
                    type="button"
                    className="grid__ghost"
                    aria-label="Insert new record in grid"
                    onClick={add}
                    onMouseLeave={adder.hideGhostTip}
                  >
                    <span ref={adder.ghostLeftRef} className="grid__ghost-left" onMouseEnter={() => adder.showGhostTip('left')}>
                      <span className="grid__ghost-plus">
                        <AppIcon name="Plus" size={16} />
                      </span>
                    </span>
                    <span
                      className="grid__ghost-right"
                      style={{ width: columnsWidth }}
                      onMouseEnter={() => adder.showGhostTip('right')}
                    />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {/* the frozen part's right edge: one line over the whole height, above the cells that scroll under it */}
        <div className="grid__frozen-edge" aria-hidden="true" />
        {/* Lesson 47b (measured): no row matches the filter */}
        {!loading && total === 0 && data.filter !== '' && <div className="grid__filtered-empty">All records are filtered</div>}
        {/* lesson 46c: drag the frozen edge to freeze more or fewer columns */}
        {!loading && cols.freezeEdges.length > 0 && (
          <FreezeDivider
            edges={cols.freezeEdges}
            count={cols.frozenCount}
            onFreeze={(count) => freezeColumns.mutate({ count })}
          />
        )}
        <div className="grid__summary">
          {/* "100,003 records": the thousands comma is ours (not checked on airtable.com); "Adding…" is ours too.
              Lesson 39 (measured): "4 records selected" while rows are ticked, "6 cells selected" for a range. */}
          <span className="grid__count" aria-live="polite">
            {adder.adding
              ? 'Adding records…'
              : loading
                ? ''
                : checkedCount > 0
                  ? `${checkedCount.toLocaleString('en-US')} ${checkedCount === 1 ? 'record' : 'records'} selected`
                  : range
                    ? `${((range.bottom - range.top + 1) * (range.right - range.left + 1)).toLocaleString('en-US')} cells selected`
                    : `${total.toLocaleString('en-US')} ${total === 1 ? 'record' : 'records'}`}
          </span>
        </div>
        {adder.ghostTip && (
          <div className="grid__ghost-tip" role="tooltip" style={{ left: adder.ghostTip.left, top: adder.ghostTip.top }}>
            {GHOST_TIP}
          </div>
        )}
        {addingField && <AddFieldPopup tableId={tableId} anchorRef={addFieldRef} onClose={() => setAddingField(false)} />}
        {headerMenus.element}
        <GridRecordMenusAndDialogs
          tableId={tableId}
          recordQuery={recordQuery}
          total={total}
          fields={fields}
          people={people}
          groups={data.groups}
          scrollRef={scrollRef}
          selection={sel}
          saveCell={cells.saveCell}
          expanded={expanded}
          setExpanded={setExpanded}
          invite={invite}
          setInvite={setInvite}
          attachTo={attachTo}
          setAttachTo={setAttachTo}
          menu={menu}
          setMenu={setMenu}
          menuAnchor={menuAnchor}
          expand={expand}
          addRow={(cellValues, near, after) => addRow(primaryId ?? null, cellValues, near, after)}
        />
        <div className="grid__pill">
          <button type="button" className="grid__pill-add" aria-label="Add record" disabled={loading} onClick={add}>
            <AppIcon name="Plus" size={16} />
          </button>
          <button type="button" className="grid__pill-more">
            <AppIcon name="MagicWand" size={16} />
            <span className="grid__pill-label">Add…</span>
          </button>
        </div>
      </div>
    </FindTextContext>
  );
}
