'use client';

import { useCallback, useRef, useState } from 'react';
import type { ViewSummary } from '@airtable/contract';
import { AppIcon } from './AppIcon';
import { ViewCreateDialog } from './ViewCreateDialog';
import { ViewCreateMenu } from './ViewCreateMenu';
import { ViewListOptions } from './ViewListOptions';
import { ViewMenu } from './ViewMenu';
import { ViewNameInput } from './ViewNameInput';

type At = { top: number; left: number };

// The suggested name in "Create new view": the first free "Grid N", counting from the number of views + 1
// (airtable.com suggested "Grid 2" next to one view)
function suggestName(views: ViewSummary[]) {
  const taken = new Set(views.map((v) => v.name));
  let n = views.length + 1;
  while (taken.has(`Grid ${n}`)) n++;
  return `Grid ${n}`;
}

// The view sidebar's inside (lessons 30 + 30b): "Create new..." (menu of view types → the Create new view dialog),
// "Find a view" with the ⚙ options, then the table's views. ViewArea draws the frame around it that opens and
// closes, and does the actual work (open, create, rename, duplicate, delete) through the on... props.
export function ViewSidebar({
  views,
  currentId,
  renamingId,
  creating,
  onOpen,
  onCreate,
  onRename,
  onRenameDone,
  onDuplicate,
  onDelete,
}: {
  views: ViewSummary[];
  currentId?: string;
  renamingId: string | null; // the view whose sidebar row is a name box right now
  creating: boolean; // the create request is on its way
  onOpen: (id: string) => void;
  onCreate: (name: string) => Promise<void>; // resolves once the view exists (the dialog closes then)
  onRename: (id: string) => void;
  onRenameDone: (id: string, name: string | null) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = views.filter((v) => v.name.toLowerCase().includes(q));

  // Which popup is open, and where (fixed position from its button)
  const [createAt, setCreateAt] = useState<At | null>(null);
  const [dialogAt, setDialogAt] = useState<At | null>(null);
  const [optionsAt, setOptionsAt] = useState<At | null>(null);
  const [rowMenu, setRowMenu] = useState<{ at: At; id: string } | null>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const rowMenuRef = useRef<HTMLElement | null>(null); // the ⋯ that opened the row menu (one ⋯ per row)
  const closeCreate = useCallback(() => setCreateAt(null), []);
  const closeDialog = useCallback(() => setDialogAt(null), []);
  const closeOptions = useCallback(() => setOptionsAt(null), []);
  const closeRowMenu = useCallback(() => setRowMenu(null), []);

  // Create new: to the right of the button, tops lined up (airtable.com: 8px gap). Grid swaps the menu for the
  // Create new view dialog at the same place.
  function toggleCreate() {
    if (createAt) return closeCreate();
    const r = createRef.current!.getBoundingClientRect();
    setCreateAt({ top: r.top, left: r.right + 8 });
  }
  function openDialog() {
    setDialogAt(createAt);
    setCreateAt(null);
  }
  function create(name: string) {
    onCreate(name).then(closeDialog, () => {}); // failed: the dialog stays open, so nothing typed is lost
  }
  // ⚙: 8px under the button, left edges lined up
  function toggleOptions() {
    if (optionsAt) return closeOptions();
    const r = gearRef.current!.getBoundingClientRect();
    setOptionsAt({ top: r.bottom + 8, left: r.left });
  }
  function toggleRowMenu(id: string, button: HTMLElement) {
    if (rowMenu?.id === id) return closeRowMenu();
    rowMenuRef.current = button;
    const r = button.getBoundingClientRect();
    const row = button.closest('.view-row')!.getBoundingClientRect();
    // Top on the row's bottom edge, left edge 8px left of the ⋯'s centre (matched from the user's airtable.com
    // screenshot at 1.5x, not measured in the DOM)
    setRowMenu({ at: { top: row.bottom, left: r.left + r.width / 2 - 8 }, id });
  }

  return (
    <div className="view-nav__inner">
      <div className="view-nav__top">
        <button
          ref={createRef}
          type="button"
          className="view-create"
          aria-haspopup="true"
          aria-expanded={createAt !== null || dialogAt !== null}
          onClick={toggleCreate}
        >
          <AppIcon name="Plus" size={16} />
          <span>Create new...</span>
        </button>
        <div className="view-find">
          <input
            className="view-find__input"
            aria-label="Find a view"
            placeholder="Find a view"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <AppIcon name="MagnifyingGlass" size={14} className="view-find__icon" />
          <button
            ref={gearRef}
            type="button"
            className="view-find__options"
            aria-label="View list options"
            aria-haspopup="true"
            aria-expanded={optionsAt !== null}
            onClick={toggleOptions}
          >
            <AppIcon name="Cog" size={16} />
          </button>
        </div>
      </div>

      <div className="view-list">
        <ul role="listbox" aria-label="Views">
          {shown.length === 0 && <li className="view-list__empty">No matching views</li>}
          {shown.map((v) => {
            const renaming = v.id === renamingId;
            return (
              <li
                key={v.id}
                role="option"
                aria-selected={v.id === currentId}
                tabIndex={0}
                className={`view-row${renaming ? ' is-renaming' : ''}`}
                onClick={() => !renaming && onOpen(v.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(v.id);
                }}
              >
                <span className="view-row__main">
                  <AppIcon name="GridFeature" size={16} className="view-row__icon view-icon--grid" />
                  {/* On hover the grid icon turns into a ☆ (airtable.com). Decorative: no favorites list yet */}
                  {!renaming && (
                    <button
                      type="button"
                      className="view-row__fav"
                      aria-label="Add to ‘My favorites’"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <AppIcon name="Star" size={16} />
                    </button>
                  )}
                  {renaming ? (
                    <ViewNameInput
                      initial={v.name}
                      label="Rename view"
                      className="view-row__input"
                      onDone={(name) => onRenameDone(v.id, name)}
                    />
                  ) : (
                    <span className="view-row__name">{v.name}</span>
                  )}
                </span>
                {!renaming && (
                  <>
                    {/* Shown on hover (and while its menu is open or the row has focus) */}
                    <button
                      type="button"
                      className="view-row__menu"
                      aria-label="Menu"
                      aria-haspopup="true"
                      aria-expanded={rowMenu?.id === v.id}
                      onClick={(e) => {
                        e.stopPropagation(); // the row's own click would open the view
                        toggleRowMenu(v.id, e.currentTarget);
                      }}
                    >
                      <AppIcon name="Overflow" size={16} />
                    </button>
                    {/* Drag to reorder: decorative (not built) */}
                    <span className="view-row__drag" aria-hidden="true">
                      <AppIcon name="DotsSixVertical" size={16} />
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {createAt && <ViewCreateMenu at={createAt} anchorRef={createRef} onClose={closeCreate} onGrid={openDialog} />}
      {dialogAt && (
        <ViewCreateDialog
          at={dialogAt}
          anchorRef={createRef}
          suggestedName={suggestName(views)}
          busy={creating}
          onCreate={create}
          onClose={closeDialog}
        />
      )}
      {optionsAt && <ViewListOptions at={optionsAt} anchorRef={gearRef} onClose={closeOptions} />}
      {rowMenu && (
        <ViewMenu
          variant="row"
          at={rowMenu.at}
          anchorRef={rowMenuRef}
          onlyView={views.length <= 1}
          onClose={closeRowMenu}
          onRename={() => onRename(rowMenu.id)}
          onDuplicate={() => onDuplicate(rowMenu.id)}
          onDelete={() => onDelete(rowMenu.id)}
        />
      )}
    </div>
  );
}