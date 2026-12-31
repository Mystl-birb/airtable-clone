// The grid's body rows (split out of Grid.tsx):
// - GridRecordRow: one record's row (left block + one cell per column)
// - GridSkeletonRow: a row whose page hasn't loaded yet
// - GridAttachmentCellBar: the bar inside a selected attachment cell
// - GridPoppedRowTag: the orange "Row filtered" tag
import { flexRender, type Row } from '@tanstack/react-table';
import type { Collaborator, FieldSummary, RecordRow, Attachment } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { CellEditor, TEXT_EDITABLE, cellText, type EditorExit } from '@/components/cell-editors/CellEditor';
import { SelectCellEditor } from '@/components/cell-editors/SelectCellEditor';
import { MultiSelectCell } from '@/components/cell-editors/MultiSelectCellEditor';
import { DateCellEditor } from '@/components/cell-editors/DateCellEditor';
import { UserCellEditor } from '@/components/cell-editors/UserCellEditor';
import {
  EDITOR_PARTS,
  LAST_ROW_HINT,
  POPUP_EDITORS,
  type Editing,
  ACTIONS_WIDTH,
  POPPED_TITLE,
} from './gridConstantsAndTypes';
import { Skeleton } from '@/components/ui/Skeleton';
import { AttachmentThumbs } from './GridCell';

// One record's row: the left block (grab, number / checkbox on hover, expand) + one cell per column.
// cursorFieldId = the selected cell's column when the selected cell is in this row (null = the left block,
// undefined = not in this row); editing: it is being edited; hint: the last-row hint shows in it.
// Lesson 39: rangeFieldIds = the columns of the range when this row is inside it; fillFieldId = the cell with the
// fill handle; checked = the row is ticked.
export function GridRecordRow({
  row,
  index,
  popped,
  number,
  groupedIds,
  foundIds,
  foundCurrentId,
  height,
  primaryId,
  fieldsById,
  cursorFieldId,
  editing,
  hint,
  rangeFieldIds,
  fillFieldId,
  sortedIds,
  checked,
  frozenLeft,
  lastFrozenId,
  onCheck,
  onPress,
  onDragOver,
  onClickCell,
  onEdit,
  onMenu,
  onExpand,
  onSave,
  onAddChoice,
  onCloseEditor,
  people,
  onInvite,
  onAttach,
  onDropFiles,
  filteredIds,
}: {
  row: Row<RecordRow>;
  index: number;
  popped: boolean; // lesson 47c: the "Row filtered" row (index POPPED): no row number, the expand button shown
  number: number; // lesson 48: the row number shown (restarts in each group)
  foundIds: ReadonlySet<string> | undefined; // lesson 49: this row's cells that contain the find text
  foundCurrentId: string | undefined; // lesson 49: the current match's column, when it is in this row
  groupedIds: ReadonlySet<string>;
  height: number;
  primaryId: string | undefined;
  fieldsById: Map<string, FieldSummary>;
  cursorFieldId: string | null | undefined;
  editing: Editing | null;
  hint: boolean;
  rangeFieldIds: ReadonlySet<string> | null;
  fillFieldId: string | null | undefined;
  sortedIds: ReadonlySet<string>;
  frozenLeft: ReadonlyMap<string, number>;
  lastFrozenId: string | undefined;
  checked: boolean;
  onCheck: (index: number, shift: boolean) => void;
  onPress: (index: number, field: FieldSummary, e: React.MouseEvent) => void;
  onDragOver: (index: number, field: FieldSummary, e: React.MouseEvent) => void;
  onClickCell: (record: RecordRow, field: FieldSummary) => void;
  onEdit: (index: number, field: FieldSummary, startText: string) => void;
  onMenu: (index: number, record: RecordRow, field: FieldSummary, e: React.MouseEvent<HTMLElement>) => void;
  onExpand: (index: number, record: RecordRow) => void; // lesson 50: the ↗ button
  onSave: (field: FieldSummary, value: unknown) => void;
  onAddChoice: (field: FieldSummary, name: string) => void;
  onCloseEditor: (exit: EditorExit) => void;
  people: Collaborator[];
  onInvite: () => void;
  onAttach: (field: FieldSummary) => void;
  onDropFiles: (field: FieldSummary, files: File[]) => void;
  filteredIds: ReadonlySet<string>;
}) {
  const actionsSelected = cursorFieldId === null;
  return (
    <div
      role="row"
      aria-rowindex={popped ? undefined : index + 2}
      aria-selected={checked}
      aria-description={popped ? 'Row filtered' : undefined}
      data-record-id={popped ? undefined : row.original.id}
      className={['grid__row', checked && 'is-checked', popped && 'is-popped'].filter(Boolean).join(' ')}
      style={{ height }}
    >
      {/* the left block: selectable by the keyboard (← from the first column), with the same ring as a cell */}
      <div
        role="toolbar"
        aria-label={popped ? 'Filtered row actions' : `Row ${index + 1} actions`}
        className={actionsSelected ? 'grid__actions is-cursor' : 'grid__actions'}
        tabIndex={actionsSelected ? 0 : undefined}
        data-cell=""
        data-cursor={actionsSelected ? '' : undefined}
      >
        <span className="grid__grab" aria-hidden="true">
          <AppIcon name="DotsSixVertical" size={12} />
        </span>
        <span className="grid__num">
          <span className="grid__num-text">{number}</span>
          {/* lesson 39 (measured): a real checkbox, "Select row N" / "Deselect row N", blue with a white tick */}
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            aria-label={`${checked ? 'Deselect' : 'Select'} row ${index + 1}`}
            className={checked ? 'grid__check is-checked' : 'grid__check'}
            tabIndex={-1}
            onClick={(e) => onCheck(index, e.shiftKey)}
          >
            {checked && <AppIcon name="CheckBold" size={9} />}
          </button>
        </span>
        <span className="grid__expand-box">
          <button
            type="button"
            className="grid__expand"
            aria-label="Expand row"
            onClick={() => onExpand(index, row.original)}
          >
            <AppIcon name="ArrowsOutSimple" size={16} />
          </button>
        </span>
      </div>
      {row.getVisibleCells().map((cell) => {
        const field = fieldsById.get(cell.column.id);
        if (!field) return null;
        const isCursor = cell.column.id === cursorFieldId;
        const isEditing = isCursor && editing !== null;
        const isInRange = !!rangeFieldIds?.has(field.id);
        const hasFill = field.id === fillFieldId && !isEditing;
        const className = [
          'grid__td',
          field.id === primaryId && 'is-primary',
          frozenLeft.has(field.id) && 'is-frozen',
          field.id === lastFrozenId && 'is-frozen-last',
          sortedIds.has(field.id) && 'is-sorted',
          isCursor && 'is-cursor',
          isEditing && 'is-editing',
          isInRange && 'is-in-range',
          hasFill && 'has-fill',
          filteredIds.has(field.id) && 'is-filtered',
          groupedIds.has(field.id) && 'is-grouped',
          !!foundIds?.has(field.id) && 'is-found',
          field.id === foundCurrentId && 'is-found-current',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          // tabIndex: -1 = focusable by a click (so it gets the keys), 0 = the selected cell is also reached by Tab
          <div
            key={cell.id}
            role="gridcell"
            aria-selected={isCursor || isInRange}
            tabIndex={isCursor ? 0 : -1}
            className={className}
            style={{ width: cell.column.getSize(), left: frozenLeft.get(field.id) }}
            data-cell=""
            data-cursor={isCursor ? '' : undefined}
            onMouseDown={(e) => onPress(index, field, e)}
            onMouseEnter={(e) => onDragOver(index, field, e)}
            onClick={() => onClickCell(row.original, field)}
            onContextMenu={(e) => onMenu(index, row.original, field, e)}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest(EDITOR_PARTS)) return; // a double-click in the open list
              if (TEXT_EDITABLE.has(field.type)) onEdit(index, field, cellText(cell.getValue()));
              if (POPUP_EDITORS.has(field.type)) onEdit(index, field, ''); // lessons 42-43
            }}
          >
            {isEditing && field.type === 'singleSelect' ? (
              <SelectCellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onAddChoice={(name) => onAddChoice(field, name)}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isEditing && field.type === 'singleCollaborator' ? (
              <UserCellEditor
                field={field}
                value={cell.getValue()}
                people={people}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onInvite={onInvite}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isCursor && field.type === 'multipleSelects' ? (
              <MultiSelectCell
                field={field}
                value={cell.getValue()}
                open={isEditing}
                startText={editing?.startText ?? ''}
                onOpen={() => onEdit(index, field, '')}
                onSave={(value) => onSave(field, value)}
                onAddChoice={(name) => onAddChoice(field, name)}
                onClose={() => onCloseEditor(undefined)}
              />
            ) : isCursor && field.type === 'multipleAttachments' ? (
              <GridAttachmentCellBar
                files={cell.getValue()}
                onAttach={() => onAttach(field)}
                onDropFiles={(files) => onDropFiles(field, files)}
              />
            ) : isEditing && field.type === 'date' ? (
              <DateCellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText || null}
                onSave={(value) => onSave(field, value)}
                onClose={onCloseEditor}
              />
            ) : isEditing ? (
              <CellEditor
                field={field}
                value={cell.getValue()}
                startText={editing.startText}
                onSave={(value) => onSave(field, value)}
                onClose={onCloseEditor}
              />
            ) : (
              flexRender(cell.column.columnDef.cell, cell.getContext())
            )}
            {/* decorative until lesson 50 (expand a long text) and the fill handle's own lesson */}
            {isCursor && (field.type === 'multilineText' || field.type === 'multipleAttachments') && (
              <button type="button" className="grid-cell__expand" aria-label="Expand cell" tabIndex={-1}>
                <AppIcon name="ArrowsOutSimple" size={16} />
              </button>
            )}
            {hasFill && <span className="grid-cell__fill" aria-hidden="true" />}
            {isCursor && !isEditing && hint && <span className="grid-cell__hint">{LAST_ROW_HINT}</span>}
          </div>
        );
      })}
    </div>
  );
}

// A row whose page hasn't loaded yet (or the first load): its number if known, grey bars in the cells
export function GridSkeletonRow({
  index,
  number,
  height,
  widths,
  frozen,
}: {
  index?: number;
  number?: number; // lesson 48: the number inside its group
  height: number;
  widths: number[];
  frozen: number;
}) {
  return (
    <div className="grid__row" style={{ height }} aria-hidden="true">
      <div className="grid__actions">
        {index !== undefined && (
          <>
            <span className="grid__grab" />
            <span className="grid__num">
              <span className="grid__num-text">{number ?? index + 1}</span>
            </span>
          </>
        )}
      </div>
      {widths.map((width, j) => {
        // the first `frozen` cells stay put like the real ones (lesson 46c)
        const left = j < frozen ? ACTIONS_WIDTH + widths.slice(0, j).reduce((sum, w) => sum + w, 0) : undefined;
        const className = ['grid__td', j === 0 && 'is-primary', j < frozen && 'is-frozen', j === frozen - 1 && 'is-frozen-last']
          .filter(Boolean)
          .join(' ');
        return (
          <div key={j} className={className} style={{ width, left }}>
            <Skeleton width="60%" height={12} />
          </div>
        );
      })}
    </div>
  );
}

// Lesson 44b: the selected attachment cell (measured, scratchpad base24/ c180): a 24px 📎 button (grey .05, radius
// 3, 2px right gap) that opens the "Add attachment" window, then "↓ Drop files here" (11px/18 500 at .5) when the
// cell is empty, or its files (ours). Files dropped on it are uploaded at once (the text says so; ours: not tried).
export function GridAttachmentCellBar({
  files,
  onAttach,
  onDropFiles,
}: {
  files: unknown;
  onAttach: () => void;
  onDropFiles: (files: File[]) => void;
}) {
  const list = Array.isArray(files) ? (files as Attachment[]) : [];
  return (
    <div
      className="grid-cell__attach-bar"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault(); // allow the drop (else the browser opens it)
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) onDropFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <button type="button" className="grid-cell__attach" aria-label="Add attachment" tabIndex={-1} onClick={onAttach}>
        <AppIcon name="Paperclip" size={16} />
      </button>
      {list.length ? (
        <AttachmentThumbs files={list} />
      ) : (
        <span className="grid-cell__drop">
          <AppIcon name="ArrowCircleDown" size={16} />
          <span className="grid-cell__drop-text">Drop files here</span>
        </span>
      )}
    </div>
  );
}

// Lesson 47c: the orange "Row filtered" tag under the "Row filtered" row (at the left, sticky like the frozen part, so
// it stays in view when the columns scroll). Its ? shows our dark tooltip with airtable.com's text.
export function GridPoppedRowTag() {
  return (
    <div className="grid__popped-strip">
      <div className="grid__popped-tag">
        <AppIcon name="FunnelSimple" size={16} />
        Row filtered
        <span className="grid__popped-help">
          <AppIcon name="Question" size={16} />
          <span className="grid__popped-tip" role="tooltip">
            {POPPED_TITLE}
          </span>
        </span>
      </div>
    </div>
  );
}
