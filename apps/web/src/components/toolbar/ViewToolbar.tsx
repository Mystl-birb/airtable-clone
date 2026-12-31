'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { FindBar } from './FindBar';
import { ColorPopover, ROW_HEIGHTS, RowHeightMenu, ShareViewMenu, type At, type RowHeight } from './ToolbarPopups';
import { GroupPopover } from './GroupPopover';
import { HideFieldsPopover } from './HideFieldsPopover';
import { SortPopover } from './SortPopover';
import { useTable } from '@/lib/tables/useTable';
import { useMoveField, useShowOrHide, useViewFields } from '@/lib/views/useViewColumns';
import { useActiveSorts, useApplySorts, useAutoSort, useSortOnce } from '@/lib/views/useViewSorts';
import { useActiveFilters, useApplyFilters } from '@/lib/views/useViewFilters';
import { FilterPopover } from './FilterPopover';
import { CustomizeRowsPopover } from './CustomizeRowsPopover';
import type { ViewType } from '@airtable/contract';
import { useActiveGroups, useApplyGroups, useCollapsedGroups } from '@/lib/views/useViewGroups';

type Tool = 'hide' | 'filter' | 'group' | 'sort' | 'color' | 'height' | 'share' | 'levels' | 'rows';

// The buttons, in airtable.com's order. label = what is written next to the icon (Row height has none);
// aria = Airtable's aria-label; tip = its tooltip (only these two have one).
const TOOLS: { key: Tool; aria: string; label?: string; icon: IconName; tip?: string }[] = [
  { key: 'hide', aria: 'Hide fields', label: 'Hide fields', icon: 'EyeSlash' },
  { key: 'filter', aria: 'Filter rows', label: 'Filter', icon: 'FunnelSimple' },
  { key: 'group', aria: 'Group rows', label: 'Group', icon: 'Group' },
  { key: 'sort', aria: 'Sort rows', label: 'Sort', icon: 'ArrowsDownUp' },
  { key: 'color', aria: 'Row colors', label: 'Color', icon: 'PaintBucket' },
  { key: 'height', aria: 'Row height', icon: 'RowHeightSmall', tip: 'Row height' },
  { key: 'share', aria: 'Share and sync', label: 'Share and sync', icon: 'ArrowSquareOut', tip: 'Share view' },
];

// Lesson 51: a List view's toolbar (measured, scratchpad base36): Set levels (does nothing: user's choice) and
// Customize rows first, no Hide fields (Customize rows shows / hides) and no Share and sync.
const LIST_TOOLS: typeof TOOLS = [
  { key: 'levels', aria: 'Set levels', label: 'Set levels', icon: 'LevelsForListFeature' },
  { key: 'rows', aria: 'Customize rows', label: 'Customize rows', icon: 'Cog' },
  ...TOOLS.filter((t) => ['filter', 'group', 'sort', 'color', 'height'].includes(t.key)),
];

// Where each popup opens, measured on airtable.com (button = r):
// - Hide fields / Group / Sort: 4px under the button, right edge 8px past the button's right edge;
// - Filter / Color: 4px under, right edges lined up;
// - Row height: 8px under, right edges lined up;
// - Share: 8px under, left edges lined up, pushed left to stay 8px inside the window (it is 424 wide).
function placeFor(tool: Tool, r: DOMRect): At {
  const vw = document.documentElement.clientWidth; // the window without its scrollbar
  switch (tool) {
    case 'hide':
    case 'rows':
    case 'levels':
    case 'group':
    case 'sort':
      return { top: r.bottom + 4, right: vw - (r.right + 8) };
    case 'filter':
    case 'color':
      return { top: r.bottom + 4, right: vw - r.right };
    case 'height':
      return { top: r.bottom + 8, right: vw - r.right };
    case 'share':
      return { top: r.bottom + 8, left: Math.min(r.left, vw - 8 - 424) };
  }
}

// The view toolbar (lesson 31): to the right of the view header, buttons pushed to the right end, the same at every
// desktop width (airtable.com doesn't shorten them). Each button opens its popup (one at a time; a second click
// closes it). What works now: the "Find a field" boxes, Group's "See all fields", the row height choice and the
// find bar; everything else is decorative until its lesson (45 hide, 46 sort, 47 filter, 48 group, 49 search,
// 52 share). Ctrl/⌘+F opens the find bar like airtable.com (instead of the browser's own find).
// Lesson 32: the row height lives in ViewArea (the grid needs it too), so it comes in as props.
// Lesson 45: Hide fields works (the view's hidden fields + order, useViewFields). With fields hidden the button
// says "N hidden field(s)" on a light blue background (measured: rgb(196,236,255), dark text, a grey inset ring on
// hover and while open).
export function ViewToolbar({
  tableId,
  viewId,
  viewType = 'grid',
  rowHeight,
  onRowHeight,
}: {
  tableId?: string;
  viewId?: string;
  viewType?: ViewType; // lesson 51: a list has its own buttons
  rowHeight: RowHeight;
  onRowHeight: (value: RowHeight) => void;
}) {
  const { data: table } = useTable(tableId);
  const fields = table?.fields ?? [];
  const { ordered, hidden } = useViewFields(table?.fields, viewId);
  const showOrHide = useShowOrHide(viewId);
  const moveField = useMoveField(viewId);
  // only ids of fields that exist count (the server already drops the rest; this covers a field deleted just now)
  const hiddenCount = ordered.filter((f) => hidden.has(f.id)).length;
  const hideLabel = hiddenCount ? `${hiddenCount} hidden field${hiddenCount === 1 ? '' : 's'}` : null;
    // Lesson 46: with sorts the button says "Sorted by N field(s)" on light orange (measured: rgb(255,224,204))
  const { sorts, autoSort } = useActiveSorts(table?.fields, viewId);
  const applySorts = useApplySorts(viewId);
  const setAutoSort = useAutoSort(viewId); // lesson 46b
  const sortOnce = useSortOnce(tableId, viewId);
  // Lesson 46b: with "Automatically sort records" off the button is the plain grey "Sort" again (measured)
  const sortLabel =
  autoSort && sorts.length ? `Sorted by ${sorts.length} field${sorts.length === 1 ? '' : 's'}` : null;
  // Lesson 47a: with working conditions "Filtered by <field>" on light green (measured: rgb(207,245,209)). Half-made
  // conditions don't count (measured: the button stays plain "Filter"). Several fields: "Filtered by N fields" (ours).
  const { filters, filteredIds } = useActiveFilters(table?.fields, viewId);
  const applyFilters = useApplyFilters(viewId);
  const filteredNames = fields.filter((f) => filteredIds.has(f.id)).map((f) => f.name);
  const filterLabel =
    filteredNames.length === 1
      ? `Filtered by ${filteredNames[0]}`
      : filteredNames.length
        ? `Filtered by ${filteredNames.length} fields`
        : null;
  // Lesson 48 (measured): grouped, "Grouped by 1 field" / "Grouped by 2 fields" on light purple rgb(224,218,253)
  const { groups } = useActiveGroups(table?.fields, viewId);
  const applyGroups = useApplyGroups(viewId);
  const collapse = useCollapsedGroups(viewId ?? '');
  const groupLabel = groups.length ? `Grouped by ${groups.length} field${groups.length === 1 ? '' : 's'}` : null;
  const labelFor = (tool: Tool) =>
    (tool === 'hide' && hideLabel) ||
    (tool === 'filter' && filterLabel) ||
    (tool === 'group' && groupLabel) ||
    (tool === 'sort' && sortLabel) ||
    null;

  const [open, setOpen] = useState<{ tool: Tool; at: At } | null>(null);
  const anchorRef = useRef<HTMLButtonElement | null>(null); // the button whose popup is open
  const close = useCallback(() => setOpen(null), []); // useCallback: usePopup's effect depends on it

  const [find, setFind] = useState<{ key: number } | null>(null); // key: a new number = focus the input again
  const searchRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault(); // not the browser's find bar
        setFind((f) => ({ key: (f?.key ?? 0) + 1 }));
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  function toggle(tool: Tool, button: HTMLButtonElement) {
    if (tool === 'levels') return; // decorative (user's choice)
    if (open?.tool === tool) return close();
    anchorRef.current = button;
    setOpen({ tool, at: placeFor(tool, button.getBoundingClientRect()) });
  }
  function closeFind() {
    setFind(null);
    searchRef.current?.focus(); // like airtable.com: the ring comes back on 🔍
  }

  const heightIcon = ROW_HEIGHTS.find((h) => h.value === rowHeight)!.icon; // ours: the icon follows the choice
  const common = open && { at: open.at, anchorRef, onClose: close };

  return (
    <div className="view-toolbar" role="region" aria-label="View configuration">
      <div className="view-tools">
        {(viewType === 'list' ? LIST_TOOLS : TOOLS).map((t) => (
          <button
            key={t.key}
            type="button"
            className={`view-tool${t.tip ? ' has-tip' : ''}${t.key === 'hide' && hideLabel ? ' is-active' : ''}${
              t.key === 'sort' && sortLabel ? ' is-sorted' : ''
            }${t.key === 'group' && groupLabel ? ' is-grouped' : ''
            }${t.key === 'filter' && filterLabel ? ' is-filtered' : ''
            }`}
            aria-label={labelFor(t.key) || t.aria}
            aria-haspopup="true"
            aria-expanded={open?.tool === t.key}
            onClick={(e) => toggle(t.key, e.currentTarget)}
          >
            <AppIcon name={t.key === 'height' ? heightIcon : t.icon} size={16} />
            {t.label && <span className="view-tool__label">{labelFor(t.key) || t.label}</span>}
            {t.tip && (
              <span className="rail-tip rail-tip--below" aria-hidden="true">
                {t.tip}
              </span>
            )}
          </button>
        ))}
      </div>
      <button
        ref={searchRef}
        type="button"
        className="view-search has-tip"
        aria-label="toggle view search input"
        aria-expanded={find !== null}
        onClick={() => (find ? closeFind() : setFind({ key: 1 }))}
      >
        <AppIcon name="MagnifyingGlass" size={16} />
        <span className="rail-tip rail-tip--left view-search__tip" aria-hidden="true">
          Find in view
          <span className="view-search__keys">
            <kbd>ctrl</kbd>
            <kbd>f</kbd>
          </span>
        </span>
      </button>
      {find && viewId && <FindBar viewId={viewId} focusKey={find.key} onClose={closeFind} />}

      {common && open.tool === 'hide' && (
        <HideFieldsPopover
          {...common}
          fields={ordered}
          hidden={hidden}
          onShowOrHide={(fieldIds, hide) => showOrHide.mutate({ fieldIds, hidden: hide })}
          onMove={(fieldId, index, order) => moveField.mutate({ fieldId, index, order })}
        />
      )}
      {common && open.tool === 'rows' && (
        <CustomizeRowsPopover
          {...common}
          fields={ordered}
          hidden={hidden}
          onShowOrHide={(fieldIds, hide) => showOrHide.mutate({ fieldIds, hidden: hide })}
        />
      )}
      {common && open.tool === 'filter' && tableId && (
        <FilterPopover
          {...common}
          tableId={tableId}
          fields={ordered}
          filters={filters}
          onChange={(next) => applyFilters.mutate(next)}
        />
      )}
      {common && open.tool === 'group' && (
        <GroupPopover
          {...common}
          fields={fields}
          groups={groups}
          onChange={(next) => applyGroups.mutate(next)}
          onCollapseAll={collapse.collapseAll}
          onExpandAll={collapse.expandAll}
        />
      )}
      {common && open.tool === 'sort' && (
        <SortPopover
          {...common}
          fields={fields}
          sorts={sorts}
          autoSort={autoSort}
          onChange={(next) => applySorts.mutate(next)}
          onAutoSort={(on) => setAutoSort.mutate(on)}
          onSortOnce={() => {
            sortOnce.mutate(); // the rows reorder when the server is done (~8 s on 100k rows)
            close(); // measured: the popup closes at once
          }}
        />
      )}
      {common && open.tool === 'color' && <ColorPopover {...common} />}
      {common && open.tool === 'height' && (
      <RowHeightMenu {...common} value={rowHeight} onChange={onRowHeight} />
      )}
      {common && open.tool === 'share' && <ShareViewMenu {...common} />}
    </div>
  );
}