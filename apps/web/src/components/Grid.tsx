'use client';

import { useMemo } from 'react';
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { FieldSummary, RecordRow } from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { GridCell } from './GridCell';
import { Skeleton } from './Skeleton';
import { FIELD_ICON } from '@/lib/fieldIcons';
import { ROW_PX, useRowHeight } from '@/lib/rowHeight';
import { useRecords } from '@/lib/useRecords';
import { useTable } from '@/lib/useTable';

// One empty array made once: `records ?? []` inside the component would be a NEW array on every render, and
// TanStack Table would rebuild all its rows each time (it compares data by reference).
const EMPTY: RecordRow[] = [];
const SKELETON_ROWS = [0, 1, 2]; // ours: 3 grey rows while loading (a new base has 3 records)
const COLUMN_WIDTH = 180; // airtable.com's default column width (lesson 37 makes it resizable)

const column = createColumnHelper<RecordRow>();

// The read-only grid (lesson 32) with TanStack Table v8. TanStack Table is "headless": it draws nothing. We give it
// the data (records) and the columns (one per field); it gives back header groups, rows and cells, already in
// order, and we draw them with our own divs. Python comparison: like a pandas DataFrame that knows its columns and
// rows but leaves the printing to you.
// Layout = one scroll box (.grid) for both directions: the header row sticks to the top, the left block (row number,
// 84 wide) and the primary column stick to the left, like airtable.com. All rows are in the DOM for now; lesson 33
// keeps only the visible ones (TanStack Virtual) so 100k rows scroll smoothly.
// Decorative until their lessons: checkboxes (39), expand button (50), column menu ⌄ (44), + Add field (40),
// the + row and the bottom buttons (34).
export function Grid({ tableId }: { tableId: string }) {
  const { data: table } = useTable(tableId);
  const { data: records, isPending } = useRecords(tableId);
  const rowHeight = ROW_PX[useRowHeight()];

  // useMemo: a new columns array on every render would make TanStack Table rebuild its columns every time.
  // Each column closes over its field, so the header and the cells know the field's name, type and options.
  const fields = table?.fields;
  const columns = useMemo(
    () =>
      (fields ?? []).map((field) =>
        column.accessor((record) => record.cells[field.id], {
          id: field.id,
          size: COLUMN_WIDTH,
          header: () => <GridHeader field={field} />,
          cell: (ctx) => <GridCell field={field} value={ctx.getValue()} />,
        }),
      ),
    [fields],
  );

  const grid = useReactTable({ data: records ?? EMPTY, columns, getCoreRowModel: getCoreRowModel() });
  const primaryId = fields?.find((f) => f.isPrimary)?.id;
  const loading = isPending || !table;
  const count = records?.length ?? 0;
  // The + row's right part spans the scrolling columns (all but the frozen primary) + 1 for the last right line,
  // like airtable.com (901 = 5 x 180 + 1)
  const primarySize = primaryId ? grid.getColumn(primaryId)?.getSize() ?? 0 : 0;
  const columnsWidth = grid.getTotalSize() - primarySize + 1;

  return (
    <div className="grid-wrap">
      <div className="grid" role="grid" aria-label="Grid view" aria-rowcount={count + 1} aria-busy={loading}>
        <div className="grid__inner">
          <div className="grid__head" role="row">
            <div className="grid__corner">
              <span className="grid__check" aria-hidden="true" />
            </div>
            {grid.getHeaderGroups()[0].headers.map((header) => (
              <div
                key={header.id}
                role="columnheader"
                className={header.column.id === primaryId ? 'grid__th is-primary' : 'grid__th'}
                style={{ width: header.getSize() }}
              >
                {flexRender(header.column.columnDef.header, header.getContext())}
              </div>
            ))}
            <button type="button" className="grid__add-field" aria-label="Add field" title="Add field">
              <AppIcon name="Plus" size={16} />
            </button>
          </div>

          {loading
            ? SKELETON_ROWS.map((i) => (
                <div key={i} className="grid__row" style={{ height: rowHeight }} aria-hidden="true">
                  <div className="grid__actions" />
                  {(fields ?? [undefined, undefined, undefined]).map((f, j) => (
                    <div key={j} className={j === 0 ? 'grid__td is-primary' : 'grid__td'} style={{ width: COLUMN_WIDTH }}>
                      <Skeleton width="60%" height={12} />
                    </div>
                  ))}
                </div>
              ))
            : grid.getRowModel().rows.map((row) => (
                <div key={row.id} role="row" className="grid__row" style={{ height: rowHeight }}>
                  <div className="grid__actions">
                    <span className="grid__grab" aria-hidden="true">
                      <AppIcon name="DotsSixVertical" size={12} />
                    </span>
                    <span className="grid__num">
                      <span className="grid__num-text">{row.index + 1}</span>
                      <span className="grid__check" aria-hidden="true" />
                    </span>
                    <span className="grid__expand-box">
                      <button type="button" className="grid__expand" aria-label="Expand row">
                        <AppIcon name="ArrowsOutSimple" size={16} />
                      </button>
                    </span>
                  </div>
                  {row.getVisibleCells().map((cell) => (
                    <div
                      key={cell.id}
                      role="gridcell"
                      className={cell.column.id === primaryId ? 'grid__td is-primary' : 'grid__td'}
                      style={{ width: cell.column.getSize() }}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  ))}
                </div>
              ))}

          {!loading && (
            <button
              type="button"
              className="grid__ghost"
              aria-label="Add record"
              title="You can also insert a new record anywhere by pressing Shift-Enter"
            >
              <span className="grid__ghost-left">
                <span className="grid__ghost-plus">
                  <AppIcon name="Plus" size={16} />
                </span>
              </span>
              <span className="grid__ghost-right" style={{ width: columnsWidth }} />
            </button>
          )}
        </div>
      </div>
      {/* the frozen part's right edge: one line over the whole height, above the cells that scroll under it */}
      <div className="grid__frozen-edge" aria-hidden="true" />
      <div className="grid__summary">
        <span className="grid__count">{loading ? '' : `${count} ${count === 1 ? 'record' : 'records'}`}</span>
      </div>
      <div className="grid__pill">
        <button type="button" className="grid__pill-add" aria-label="Add record">
          <AppIcon name="Plus" size={16} />
        </button>
        <button type="button" className="grid__pill-more">
          <AppIcon name="MagicWand" size={16} />
          <span className="grid__pill-label">Add…</span>
        </button>
      </div>
    </div>
  );
}

// A column header: type icon, name (cut with "…"), the bell on user fields, the ⌄ menu button (shown on hover) and
// the name tooltip (CSS, on hover), all measured on airtable.com.
function GridHeader({ field }: { field: FieldSummary }) {
  return (
    <>
      <AppIcon name={FIELD_ICON[field.type]} size={16} className="grid__th-icon" />
      <span className="grid__th-name">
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