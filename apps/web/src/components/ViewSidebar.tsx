'use client';

import { useCallback, useRef, useState } from 'react';
import { AppIcon } from './AppIcon';
import { ViewCreateMenu } from './ViewCreateMenu';
import { ViewListOptions } from './ViewListOptions';
import { ViewMenu } from './ViewMenu';

type At = { top: number; left: number };

// Views are not in the database yet (lesson 30b): every table shows this one view
const VIEWS = [{ id: 'grid', name: 'Grid view' }];

// The view sidebar's inside (lesson 30): "Create new..." (menu of view types), "Find a view" with the ⚙ options,
// then the list of views. ViewArea draws the frame around it that opens and closes.
export function ViewSidebar() {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const views = VIEWS.filter((v) => v.name.toLowerCase().includes(q));

  // Which popup is open, and where (fixed position from its button)
  const [createAt, setCreateAt] = useState<At | null>(null);
  const [optionsAt, setOptionsAt] = useState<At | null>(null);
  const [rowMenuAt, setRowMenuAt] = useState<At | null>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  const rowMenuRef = useRef<HTMLButtonElement>(null);
  const closeCreate = useCallback(() => setCreateAt(null), []);
  const closeOptions = useCallback(() => setOptionsAt(null), []);
  const closeRowMenu = useCallback(() => setRowMenuAt(null), []);

  // Create new: to the right of the button, tops lined up (airtable.com: 8px gap)
  function toggleCreate() {
    if (createAt) return closeCreate();
    const r = createRef.current!.getBoundingClientRect();
    setCreateAt({ top: r.top, left: r.right + 8 });
  }
  // ⚙ and the row's ⋯: 8px under the button, left edges lined up
  function toggleOptions() {
    if (optionsAt) return closeOptions();
    const r = gearRef.current!.getBoundingClientRect();
    setOptionsAt({ top: r.bottom + 8, left: r.left });
  }
  function toggleRowMenu() {
    if (rowMenuAt) return closeRowMenu();
    const r = rowMenuRef.current!.getBoundingClientRect();
    setRowMenuAt({ top: r.bottom + 8, left: r.left });
  }

  return (
    <div className="view-nav__inner">
      <div className="view-nav__top">
        <button
          ref={createRef}
          type="button"
          className="view-create"
          aria-haspopup="true"
          aria-expanded={createAt !== null}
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
          {views.length === 0 && <li className="view-list__empty">No matching views</li>}
          {views.map((v) => (
            // The one view is always the open one; clicking it changes nothing yet (lesson 30b: switch views)
            <li key={v.id} role="option" aria-selected="true" tabIndex={0} className="view-row">
              <span className="view-row__main">
                <AppIcon name="GridFeature" size={16} className="view-row__icon view-icon--grid" />
                <span className="view-row__name">{v.name}</span>
              </span>
              {/* Shown on hover (and while its menu is open or it has focus) */}
              <button
                ref={rowMenuRef}
                type="button"
                className="view-row__menu"
                aria-label="Menu"
                aria-haspopup="true"
                aria-expanded={rowMenuAt !== null}
                onClick={toggleRowMenu}
              >
                <AppIcon name="Overflow" size={16} />
              </button>
              {/* Drag to reorder: decorative until there is more than one view */}
              <span className="view-row__drag" aria-hidden="true">
                <AppIcon name="DotsSixVertical" size={16} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      {createAt && <ViewCreateMenu at={createAt} anchorRef={createRef} onClose={closeCreate} />}
      {optionsAt && <ViewListOptions at={optionsAt} anchorRef={gearRef} onClose={closeOptions} />}
      {rowMenuAt && <ViewMenu at={rowMenuAt} anchorRef={rowMenuRef} onlyView onClose={closeRowMenu} />}
    </div>
  );
}