'use client';

// The List view's smaller parts (lesson 51, split out of ListView.tsx): a cell at rest (ListValue), a group's header
// with its ⌄ and ⋯ (GroupHeader + GroupMenu), and the round blue +'s menu (FabMenu).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { GridCell } from '@/components/grid/GridCell';
import { usePopup } from '@/lib/hooks/usePopup';
import type { GroupHead } from '@/lib/views/groupLayout';
import { INDENT } from './useListLinesPagesAndColumnWidths';

// A cell at rest: the grid's own cell content; empty = "–" (primary: "Blank…", measured)
export function ListValue({ tableId, field, value }: { tableId: string; field: FieldSummary; value: unknown }) {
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
export function GroupHeader({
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
export function FabMenu({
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
