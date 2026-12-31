// The grid's menus and windows (split out of Grid.tsx):
// - useGridColumnHeaderMenus: a column header's menu + the Edit field dialog (lesson 44)
// - GridRecordMenusAndDialogs: the record menu, the expanded record, the invite and attachment windows
import { useRef, useState, type RefObject } from 'react';
import { GROUP_MAX, type FieldSummary, type Collaborator, type RecordRow } from '@airtable/contract';
import { AddFieldPopup } from '@/components/fields/AddFieldPopup';
import { useShowToast } from '@/components/ui/Snackbar';
import { useShowOrHide } from '@/lib/views/useViewColumns';
import { useApplySorts } from '@/lib/views/useViewSorts';
import { useApplyGroups } from '@/lib/views/useViewGroups';
import { useDeleteField, useRestoreField, useUpdateField } from '@/lib/tables/useTable';
import { FieldMenu } from './FieldMenu';
import { ExpandedRecord } from '@/components/record/ExpandedRecord';
import { InviteUserDialog } from '@/components/cell-editors/InviteUserDialog';
import { AttachmentDialog } from '@/components/cell-editors/AttachmentDialog';
import {
  useDeleteRecords,
  useDeleteRows,
  type AddRecordInput,
  type CellChange,
  type RecordQuery,
  type RowRange,
} from '@/lib/records/useRecords';
import { RecordMenu } from './RecordMenu';
import type { GridCellSelection } from './useGridSelectionFocusAndRowSlides';

// Lesson 44: a column header's menu (right-click or its ⌄) and the Edit field dialog it opens (split out of
// Grid.tsx). Returns the open menu's field id (its header turns grey), openFieldMenu for the header row, and the
// menus themselves as `element`, which the grid draws.
export function useGridColumnHeaderMenus({
  tableId,
  viewId,
  groups,
  onFieldDeleted,
}: {
  tableId: string;
  viewId: string;
  groups: { fieldId: string; direction: 'asc' | 'desc' }[];
  onFieldDeleted: () => void; // the selected cell may be in that column
}) {
  const [fieldMenu, setFieldMenu] = useState<FieldSummary | null>(null);
  const [editingField, setEditingField] = useState<FieldSummary | null>(null);
  const fieldAnchor = useRef<HTMLElement | null>(null); // the header cell they hang under
  const updateField = useUpdateField(tableId);
  const deleteField = useDeleteField(tableId);
  const restoreField = useRestoreField(tableId);
  const showOrHide = useShowOrHide(viewId); // "Hide field"
  const applySorts = useApplySorts(viewId); // the Sort items
  const applyGroups = useApplyGroups(viewId); // lesson 48: "Group by this field"
  const showToast = useShowToast();

  // toggle: the ⌄ closes the menu it opened (a right-click always opens). usePopup ignores presses on the anchor (the
  // header), so this click decides alone.
  function openFieldMenu(field: FieldSummary, th: HTMLElement, toggle: boolean) {
    fieldAnchor.current = th;
    setFieldMenu((open) => (toggle && open?.id === field.id ? null : field));
  }

  // Delete field: the column goes at once (optimistic). The toast's undo (or Ctrl-Z) makes it again in the same
  // place: `index` comes from useDeleteField's onMutate (TanStack hands its result to onSuccess, 3rd argument).
  function removeField(field: FieldSummary) {
    onFieldDeleted();
    deleteField.mutate(field.id, {
      onSuccess: (deleted, _fieldId, context) =>
        showToast({
          message: 'Field moved to trash',
          hint: 'Press Ctrl-Z to undo.',
          actionLabel: 'undo',
          onAction: () => restoreField.mutate({ deleted, index: context?.index ?? -1 }),
        }),
    });
  }
  // Edit field → Save went through: "Field updated", whose undo saves the settings the field had before (ours: a
  // changed type converts back, so cells the first conversion emptied stay empty; airtable.com restores them)
  function fieldSaved(before: FieldSummary) {
    showToast({
      message: 'Field updated',
      hint: 'Press Ctrl-Z to undo.',
      actionLabel: 'undo',
      onAction: () =>
        updateField.mutate({ fieldId: before.id, name: before.name, type: before.type, options: before.options }),
    });
  }

  const element = (
    <>
      {fieldMenu && (
        <FieldMenu
          field={fieldMenu}
          anchorRef={fieldAnchor}
          onClose={() => setFieldMenu(null)}
          onEdit={() => setEditingField(fieldMenu)}
          onDelete={() => removeField(fieldMenu)}
          onHide={() => showOrHide.mutate({ fieldIds: [fieldMenu.id], hidden: true })}
          onSort={(direction) => applySorts.mutate([{ fieldId: fieldMenu.id, direction }])}
          // lesson 48 (ours): the field becomes the next group level (nothing changes if it already is one, or at
          // the limit)
          onGroup={() => {
            if (groups.some((g) => g.fieldId === fieldMenu.id) || groups.length >= GROUP_MAX) return;
            applyGroups.mutate([...groups, { fieldId: fieldMenu.id, direction: 'asc' }]);
          }}
        />
      )}
      {editingField && (
        // key: another field = a fresh dialog (its form state starts from that field)
        <AddFieldPopup
          key={editingField.id}
          tableId={tableId}
          anchorRef={fieldAnchor}
          field={editingField}
          onClose={() => setEditingField(null)}
          onSaved={fieldSaved}
        />
      )}
    </>
  );

  return { openFieldId: fieldMenu?.id, openFieldMenu, closeFieldMenu: () => setFieldMenu(null), element };
}

// The windows and menus that act on records (split out of Grid.tsx): the record menu (right-click, lesson 36:
// insert above / below, duplicate, expand, delete one or all selected), the expanded record window (lesson 50), and
// the invite and attachment windows (lesson 44b).
// The open record menu: which record, and where the mouse was. selection: set when it was opened inside a selection
// of several records (their count and row ranges)
export type RecordMenuState = {
  recordId: string;
  index: number; // lesson 50: the row and its record, for "Expand record"
  record: RecordRow;
  left: number;
  top: number;
  selection: { count: number; ranges: RowRange[] } | null;
};
type Expanded = { index: number; record?: RecordRow } | null;
type AttachTo = { recordId: string; fieldId: string } | null;

export function GridRecordMenusAndDialogs({
  tableId,
  recordQuery,
  total,
  fields,
  people,
  groups,
  scrollRef,
  selection: sel,
  saveCell,
  expanded,
  setExpanded,
  invite,
  setInvite,
  attachTo,
  setAttachTo,
  menu,
  setMenu,
  menuAnchor,
  expand,
  addRow,
}: {
  tableId: string;
  recordQuery: RecordQuery;
  total: number;
  fields: FieldSummary[];
  people: Collaborator[];
  groups: { fieldId: string }[];
  scrollRef: RefObject<HTMLDivElement | null>;
  selection: GridCellSelection;
  saveCell: (change: CellChange) => void;
  expanded: Expanded;
  setExpanded: (next: Expanded) => void;
  invite: boolean;
  setInvite: (open: boolean) => void;
  attachTo: AttachTo;
  setAttachTo: (next: AttachTo) => void;
  menu: RecordMenuState | null;
  setMenu: (next: RecordMenuState | null) => void;
  menuAnchor: RefObject<HTMLElement | null>;
  expand: (index: number, record?: RecordRow) => void;
  addRow: (
    cells?: Record<string, unknown>,
    near?: AddRecordInput['near'],
    after?: (index: number | null) => void,
  ) => void;
}) {
  const deleteRecords = useDeleteRecords(tableId);
  const deleteRows = useDeleteRows(tableId, recordQuery);

  return (
    <>
      {expanded && (
        <ExpandedRecord
          key={expanded.index} // a fresh window per row: its own copy, scroll and focus
          tableId={tableId}
          query={recordQuery}
          index={expanded.index}
          total={total}
          start={expanded.record}
          fields={fields}
          people={people}
          onMove={(index) => setExpanded({ index })}
          onSave={(recordId, fieldId, value) => saveCell({ recordId, fieldId, value })}
          onDelete={(recordId) => {
            setExpanded(null);
            if (sel.cursor?.index === expanded.index) sel.moveTo(null); // the selected row is going
            deleteRecords.mutate([recordId]);
          }}
          // the same request as the record menu's Duplicate; once the copy is in the pages, the window shows it (ours)
          onDuplicate={(recordId) =>
            addRow(undefined, { recordId, side: 'below', duplicate: true }, (index) =>
              setExpanded(index === null ? null : { index }),
            )
          }
          onAttach={(recordId, fieldId) => setAttachTo({ recordId, fieldId })}
          onInvite={() => setInvite(true)}
          onClose={() => {
            setExpanded(null);
            // the focus goes back to the grid (measured: back on the cell)
            (scrollRef.current?.querySelector<HTMLElement>('[data-cursor]') ?? scrollRef.current)?.focus({
              preventScroll: true,
            });
          }}
        />
      )}
      {invite && (
        <InviteUserDialog
          tableId={tableId}
          onClose={() => setInvite(false)} // the grid's focus effect puts the focus back on the selected cell
        />
      )}
      {attachTo && (
        <AttachmentDialog
          tableId={tableId}
          recordId={attachTo.recordId}
          fieldId={attachTo.fieldId}
          onClose={() => setAttachTo(null)}
        />
      )}
      {menu && (
        <RecordMenu
          at={{ left: menu.left, top: menu.top }}
          anchorRef={menuAnchor}
          count={menu.selection?.count}
          onClose={() => setMenu(null)}
          onExpand={() => expand(menu.index, menu.record)}
          onInsert={(how) =>
            addRow(
              // grouped: a blank row starts with the row's group values, so it stays in that group (ours)
              how === 'duplicate' || !groups.length
                ? undefined
                : Object.fromEntries(groups.map((g) => [g.fieldId, menu.record.cells[g.fieldId] ?? null])),
              { recordId: menu.recordId, side: how === 'above' ? 'above' : 'below', duplicate: how === 'duplicate' },
            )
          }
          onDelete={() => {
            sel.moveTo(null);
            if (!menu.selection) {
              deleteRecords.mutate([menu.recordId]);
              return;
            }
            sel.clearChecked();
            deleteRows.mutate(menu.selection.ranges);
          }}
        />
      )}
    </>
  );
}
