// The grid's header rows and how each line is drawn (split out of Grid.tsx):
// - GridHeaderRow + GridColumnHeaderCell: the sticky header row and what is inside one column header
// - GridGroupHeaderRow: a group's header line (lesson 48)
// - renderGroupLine / renderRecordRow: draw one virtual line (group header, group +, gap, or a record row)
import type { RefObject } from 'react';
import { flexRender, type Table, type Row } from '@tanstack/react-table';
import { type FieldSummary, type RecordRow, formatNumber, type Collaborator } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import type { FindMatch } from '@/lib/views/useFindInView';
import { FIELD_ICON } from '@/lib/format/fieldIcons';
import { cellText, type EditorExit } from '@/components/cell-editors/CellEditor';
import type { GroupHead, LayoutLine } from '@/lib/views/groupLayout';
import { GridCell } from './GridCell';
import type { useAddChoice, useUploadAttachment } from '@/lib/records/useRecords';
import { GridRecordRow } from './GridRows';
import { ACTIONS_WIDTH } from './gridConstantsAndTypes';
import type { GridCellSelection } from './useGridSelectionFocusAndRowSlides';
import type {
  useGridRecordPagesAndScrolling,
  useGridTanstackTableColumns,
  useGridFindInViewMatches,
} from './useGridRecordsColumnsAndFind';
import type { useGridCellClicksAndSaving } from './useGridMouseKeyboardAndAddRecord';

// The grid's sticky header row (split out of Grid.tsx): the select-all checkbox in the corner (lesson 39), one header
// cell per column (TanStack's headers: tints for sorted / filtered / grouped / find matches, the resize handle of
// lesson 37, the column menu of lesson 44) and the + "Add field" button (lesson 40).
export function GridHeaderRow({
  grid,
  loading,
  allChecked,
  checkedCount,
  onCheckAll,
  primaryId,
  fieldsById,
  frozenLeft,
  lastFrozenId,
  sortedIds,
  filteredIds,
  groupedIds,
  foundHeaders,
  currentMatch,
  openFieldId,
  onFieldMenu,
  onCloseFieldMenu,
  addingField,
  addFieldRef,
  onToggleAddField,
  onHeaderResize,
}: {
  grid: Table<RecordRow>;
  loading: boolean;
  allChecked: boolean;
  checkedCount: number;
  onCheckAll: () => void;
  primaryId: string | undefined;
  fieldsById: Map<string, FieldSummary>;
  frozenLeft: ReadonlyMap<string, number>;
  lastFrozenId: string | undefined;
  sortedIds: ReadonlySet<string>;
  filteredIds: ReadonlySet<string>;
  groupedIds: ReadonlySet<string>;
  foundHeaders: ReadonlySet<string>;
  currentMatch: FindMatch | undefined;
  openFieldId: string | undefined;
  onFieldMenu: (field: FieldSummary, th: HTMLElement, toggle: boolean) => void;
  onCloseFieldMenu: () => void;
  addingField: boolean;
  addFieldRef: RefObject<HTMLButtonElement | null>;
  onToggleAddField: () => void;
  onHeaderResize: (e: React.PointerEvent) => void; // lesson 37b: a bottom edge drags the whole row's height
}) {
  return (
    <div className={allChecked ? 'grid__head is-all-checked' : 'grid__head'} role="row" aria-rowindex={1}>
      <div className="grid__corner">
        {/* lesson 39: ticks every row. aria-checked "mixed" = only some are ticked (ours, like the labels) */}
        <button
          type="button"
          role="checkbox"
          aria-checked={allChecked ? true : checkedCount > 0 ? 'mixed' : false}
          aria-label={allChecked ? 'Deselect all rows' : 'Select all rows'}
          className={allChecked ? 'grid__check is-checked' : 'grid__check'}
          tabIndex={-1}
          disabled={loading}
          onClick={onCheckAll}
        >
          {allChecked && <AppIcon name="CheckBold" size={9} />}
        </button>
      </div>
      {grid.getHeaderGroups()[0].headers.map((header) => {
        const id = header.column.id;
        return (
          <div
            key={header.id}
            role="columnheader"
            className={[
              'grid__th',
              id === primaryId && 'is-primary',
              frozenLeft.has(id) && 'is-frozen', // lesson 46c: sticky
              id === lastFrozenId && 'is-frozen-last', // its right line
              header.column.getIsResizing() && 'is-resizing',
              openFieldId === id && 'is-menu-open', // lesson 44: grey while its menu is open
              sortedIds.has(id) && 'is-sorted',
              filteredIds.has(id) && 'is-filtered', // lesson 47a: a filtered column is green
              groupedIds.has(id) && 'is-grouped', // lesson 48: a grouped column is light purple
              foundHeaders.has(id) && 'is-found', // lesson 49: its NAME contains the find text
              currentMatch?.index === null && currentMatch.fieldId === id && 'is-found-current',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ width: header.getSize(), left: frozenLeft.get(id) }}
            onContextMenu={(e) => {
              const field = fieldsById.get(id);
              if (!field) return;
              e.preventDefault(); // no browser menu
              onFieldMenu(field, e.currentTarget, false);
            }}
            onClick={(e) => {
              const field = fieldsById.get(id);
              if (field && (e.target as HTMLElement).closest('.grid__th-menu')) {
                onFieldMenu(field, e.currentTarget, true);
              } else if (openFieldId) {
                onCloseFieldMenu(); // a click elsewhere on its header closes the menu too
              }
            }}
          >
            {flexRender(header.column.columnDef.header, header.getContext())}
            {/* the drag handle: 16px wide over the header's right line (8px each side), with a blue line in it
                on hover and while dragging (CSS). getResizeHandler() starts TanStack's drag on mousedown. */}
            <div className="grid__resize" aria-hidden="true" onMouseDown={header.getResizeHandler()} />
            <div
              className="grid__head-resize"
              aria-hidden="true"
              onPointerDown={onHeaderResize}
              onMouseMove={(e) => e.currentTarget.style.setProperty('--tip-x', `${e.nativeEvent.offsetX}px`)}
            >
              <span className="grid__head-resize-tip">Drag to resize</span>
            </div>
          </div>
        );
      })}
      <button
        ref={addFieldRef}
        type="button"
        className={addingField ? 'grid__add-field is-open' : 'grid__add-field'}
        aria-label="Add field"
        aria-haspopup="dialog"
        aria-expanded={addingField}
        title="Add field"
        disabled={loading}
        onClick={onToggleAddField}
      >
        <AppIcon name="Plus" size={16} />
      </button>
    </div>
  );
}

// What is inside one column header (the TanStack column's `header`): type icon, name (cut with "…"), the bell on
// user fields, the ⌄ menu button (shown on hover) and the name tooltip (CSS, on hover), all measured on airtable.com.
export function GridColumnHeaderCell({ field }: { field: FieldSummary }) {
  return (
    <>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="grid__th-icon" />
      <span className="grid__th-name">
        {/* lesson 49: a matching NAME only tints the header (is-found); airtable.com marks no letters in it */}
        <span className="grid__th-text">{field.name}</span>
        {field.type === 'singleCollaborator' && (
          <span className="grid__th-bell" aria-hidden="true">
            <AppIcon name="Bell" size={16} />
          </span>
        )}
      </span>
      <button type="button" className="grid__th-menu" aria-label={`Open ${field.name} column menu`}>
        <AppIcon name="ChevronDown" size={16} />
      </button>
      <span className="grid__th-tip" role="tooltip">
        {field.name}
      </span>
    </>
  );
}

// Lesson 48: a group's header line (measured, scratchpad base32/): 48 tall, the grid's grey rgb(246,248,252).
// Left (sticky, as wide as the frozen part): the ⌄ button (32 wide, px 8; turned when collapsed), the field name
// (9px caps, ls .9, grey) over the value (14px/18 600; a select as its pill; empty "(Empty)" = ours), the count at the
// right (11px grey, m 0 15 0 20) over a fade. Then one cell per scrolling column: a number column shows "Sum" and
// its total (measured), the others nothing (airtable.com: "Summary" on hover, not built). Inner levels indent 16.
export function GridGroupHeaderRow({
  head,
  tableId,
  field,
  fields,
  frozenWidth,
  columnWidth,
  frozenLeft,
  onToggle,
}: {
  head: GroupHead;
  tableId: string;
  field: FieldSummary | undefined;
  fields: FieldSummary[];
  frozenWidth: number;
  columnWidth: (fieldId: string) => number;
  frozenLeft: ReadonlyMap<string, number>;
  onToggle: () => void;
}) {
  const empty = head.value === null || (Array.isArray(head.value) && head.value.length === 0);
  const name = field?.name ?? '';
  const indent = head.levels > 1 ? head.level * 16 : 16; // measured: one level = ml 16; two = 0 then 16
  return (
    <div
      role="row"
      className={['grid__group-head', head.level === head.levels - 1 && 'is-innermost', head.collapsed && 'is-collapsed']
        .filter(Boolean)
        .join(' ')}
      style={{ height: head.size }}
    >
      <div className="grid__group-label" style={{ width: frozenWidth }}>
        <button
          type="button"
          className="grid__group-toggle"
          style={{ marginLeft: indent }}
          aria-expanded={!head.collapsed}
          aria-label={`${name}: ${empty ? 'Empty' : cellText(head.value) || 'value'}. ${
            head.collapsed ? 'Collapsed. Press to expand group' : 'Expanded. Press to collapse group'
          }`}
          onClick={onToggle}
        >
          <AppIcon name="ChevronDown" size={16} />
        </button>
        <div className="grid__group-text">
          <p className="grid__group-name">{name}</p>
          <div className="grid__group-value">
            {empty || !field ? (
              <span className="grid__group-empty">(Empty)</span>
            ) : (
              <GridCell tableId={tableId} field={field} value={head.value} />
            )}
          </div>
        </div>
        <div className="grid__group-count">
          <p>{head.count.toLocaleString('en-US')}</p>
        </div>
      </div>
      {fields
        .filter((f) => !frozenLeft.has(f.id))
        .map((f) => {
          const sum = head.sums[f.id];
          return (
            <div key={f.id} className="grid__group-cell" style={{ width: columnWidth(f.id) }}>
              {f.type === 'number' && sum !== undefined && (
                <span className="grid__group-sum">
                  <span className="grid__group-sum-label">Sum</span>
                  {sum === null ? '' : formatNumber(sum, f.options)}
                </span>
              )}
            </div>
          );
        })}
    </div>
  );
}

// Drawing one line of the grid (split out of Grid.tsx): a record's row (GridRecordRow with every prop it needs, the
// virtual rows and the "Row filtered" row), and lesson 48's other lines (a group header, a group's + row, the gap).
// Plain functions, called while Grid renders: `g` is everything they read from it.
export type GridLineContext = {
  tableId: string;
  tableFields: FieldSummary[];
  fields: FieldSummary[];
  fieldsById: Map<string, FieldSummary>;
  primaryId: string | undefined;
  people: Collaborator[];
  columnsWidth: number;
  data: ReturnType<typeof useGridRecordPagesAndScrolling>;
  cols: ReturnType<typeof useGridTanstackTableColumns>;
  sel: GridCellSelection;
  find: ReturnType<typeof useGridFindInViewMatches>;
  cells: ReturnType<typeof useGridCellClicksAndSaving>;
  addChoice: ReturnType<typeof useAddChoice>;
  uploadAttachment: ReturnType<typeof useUploadAttachment>;
  addRowInGroup: (cells: Record<string, unknown>) => void;
  openMenu: (index: number, record: RecordRow, fieldId: string, e: React.MouseEvent<HTMLElement>) => void;
  expand: (index: number, record?: RecordRow) => void;
  closeEditor: (exit: EditorExit) => void;
  checkRow: (index: number, shift: boolean) => void;
  openInvite: () => void;
  openAttachments: (recordId: string, fieldId: string) => void;
};

// Lesson 48: the lines of a grouped grid that aren't records
export function renderGroupLine(g: GridLineContext, line: Exclude<LayoutLine, { kind: 'row' }>, key: React.Key) {
  if (line.kind === 'gap') return <div key={key} className="grid__group-gap" style={{ height: line.size }} />;
  if (line.kind === 'add') {
    return (
      <button
        key={key}
        type="button"
        className="grid__ghost grid__group-add"
        aria-label="Insert new record in group"
        onClick={() => g.addRowInGroup(line.cells)}
      >
        <span className="grid__ghost-left">
          <span className="grid__ghost-plus">
            <AppIcon name="Plus" size={16} />
          </span>
        </span>
        <span className="grid__ghost-right" style={{ width: g.columnsWidth }} />
      </button>
    );
  }
  return (
    <GridGroupHeaderRow
      key={key}
      head={line}
      tableId={g.tableId}
      field={g.tableFields.find((f) => f.id === line.fieldId)}
      fields={g.fields}
      frozenWidth={ACTIONS_WIDTH + g.cols.frozenWidth}
      columnWidth={g.cols.columnWidth}
      frozenLeft={g.cols.frozenLeft}
      onToggle={() => g.data.collapse.toggle(line.key)}
    />
  );
}

// One drawn record row (the virtual rows, and lesson 47c's "Row filtered" row with index POPPED). The props that
// compare with cursor / range / fill need no special case for it: those hold POPPED exactly while it is the selected
// row. Lesson 48: number = the row number shown (1.. inside its group); otherwise index + 1
export function renderRecordRow(
  g: GridLineContext,
  row: Row<RecordRow>,
  index: number,
  key: React.Key,
  isPopped = false,
  number?: number,
) {
  const { sel, find, cells, data, cols } = g;
  const { cursor, range, fill } = sel;
  const { currentMatch } = find;
  return (
    <GridRecordRow
      key={key}
      row={row}
      index={index}
      number={number ?? index + 1}
      groupedIds={data.groupedIds}
      foundIds={isPopped ? undefined : find.foundRows.get(index)}
      foundCurrentId={!isPopped && currentMatch?.index === index ? currentMatch.fieldId : undefined}
      popped={isPopped}
      height={data.rowHeight}
      primaryId={g.primaryId}
      fieldsById={g.fieldsById}
      filteredIds={data.filteredIds}
      cursorFieldId={cursor?.index === index ? cursor.fieldId : undefined}
      editing={cursor?.index === index ? sel.editing : null}
      hint={cursor?.index === index && sel.lastRowHint}
      rangeFieldIds={range && index >= range.top && index <= range.bottom ? sel.rangeFieldIds : null}
      fillFieldId={fill?.index === index ? fill.fieldId : undefined}
      sortedIds={data.sortedIds}
      frozenLeft={cols.frozenLeft}
      lastFrozenId={cols.lastFrozenId}
      checked={!isPopped && sel.isChecked(index)}
      onCheck={isPopped ? () => {} : g.checkRow} // its number is hidden (measured): nothing to tick
      onPress={cells.pressCell}
      onDragOver={cells.dragOver}
      onClickCell={cells.clickCell}
      onEdit={cells.edit}
      onMenu={(i, record, field, e) => g.openMenu(i, record, field.id, e)}
      onExpand={g.expand}
      onSave={(field, value) => cells.saveCell({ recordId: row.id, fieldId: field.id, value })}
      onAddChoice={(field, name) =>
        g.addChoice.mutate(
          { recordId: row.id, fieldId: field.id, name },
          // lesson 47c: the "Row filtered" row's copy isn't in the cached pages useAddChoice changes
          {
            onSuccess: ({ record }) =>
              sel.setPopped((cur) => (cur && cur.record.id === record.id ? { ...cur, record } : cur)),
          },
        )
      }
      onCloseEditor={g.closeEditor}
      people={g.people}
      onInvite={g.openInvite}
      onAttach={(field) => g.openAttachments(row.id, field.id)}
      // lesson 44b: files dropped on the selected attachment cell go straight in, one upload each
      onDropFiles={(field, files) => {
        for (const file of files) {
          const signal = new AbortController().signal;
          g.uploadAttachment.mutate({ recordId: row.id, fieldId: field.id, file, signal, onProgress: () => {} });
        }
      }}
    />
  );
}
