'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTableNav } from '@/lib/tables/useTableNav';
import { Grid } from '@/components/grid/Grid';
import { useBase } from '@/lib/bases/useBase';
import { useCreateView, useDeleteView, useDuplicateView, useRenameView } from '@/lib/views/useViews';
import { RowHeightContext } from '@/lib/records/rowHeight';
import type { RowHeight } from '@/components/toolbar/ToolbarPopups';
import { AppIcon } from '@/components/ui/AppIcon';
import { ViewMenu } from './ViewMenu';
import { ViewNameInput } from './ViewNameInput';
import { VIEW_ICON, ViewSidebar } from './ViewSidebar';
import { ListView } from '@/components/list/ListView';
import type { ViewType } from '@airtable/contract';
import { ViewToolbar } from '@/components/toolbar/ViewToolbar';

// How long the sidebar stays after the mouse leaves it while it only "peeks" (airtable.com: it started closing
// between 100 and 300ms after; we use 200)
const HIDE_DELAY = 200;

// Where a name is being edited: in the view's sidebar row, or in the header (after Duplicate view, like airtable.com)
type Renaming = { id: string; place: 'row' | 'head' } | null;

// Everything under the table tabs (lesson 30). Two rows:
// - top, 48px: the view header (☰ + the open view's name ⌄, 280 wide) and the toolbar next to it (lesson 31);
// - below: the view sidebar (280 wide, or 0 when closed; the width slides in 0.2s) and the view's page (children).
// ☰ pins the sidebar open or closed. While it is closed, hovering ☰ opens it for a moment ("peek"), pushing the page
// over like the open state; leaving ☰ and the sidebar closes it again after HIDE_DELAY.
// Lesson 30b: the views come from the base page's cache (useBase); the open table and view come from the URL
// /base/{baseId}/{tableId}/{viewId}. This component lives in the layout, above the page that owns those
// params, so useParams reads them (like TableBar). All four view actions run here.
export function ViewArea({ children }: { children: React.ReactNode }) {
  const { baseId } = useParams<{ baseId: string }>();
  const { tableId, viewId, show } = useTableNav(); // lesson 46d: what the screen shows (the click, then the URL)
  const { data: base } = useBase(baseId);
  const views = base?.tables.find((t) => t.id === tableId)?.views ?? [];
  const view = views.find((v) => v.id === viewId); // undefined while loading or before TableGate fixes the URL

  const createView = useCreateView(baseId);
  const renameView = useRenameView(baseId);
  const duplicateView = useDuplicateView(baseId);
  const deleteView = useDeleteView(baseId);
  const [renaming, setRenaming] = useState<Renaming>(null);
  // Lesson 32: the toolbar sets it, the grid (in the page below) reads it through RowHeightContext.
  // Not saved: a reload goes back to Short (ours).
  const [rowHeight, setRowHeight] = useState<RowHeight>('short');

  const [pinned, setPinned] = useState(true);
  const [peek, setPeek] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const shown = pinned || peek;

  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);
  const nameRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuAt(null), []); // useCallback: usePopup's effect depends on it

  useEffect(() => () => window.clearTimeout(hideTimer.current), []); // no timer left running after the page closes

  function cancelHide() {
    window.clearTimeout(hideTimer.current);
  }
  function hideSoon() {
    cancelHide();
    hideTimer.current = window.setTimeout(() => setPeek(false), HIDE_DELAY);
  }
  function startPeek() {
    if (pinned) return;
    cancelHide();
    setPeek(true);
  }
  function leave() {
    if (!pinned) hideSoon();
  }

  function toggle() {
    if (pinned) {
      // airtable.com closes it a moment after the click, not at once: same as leaving a peek
      setPinned(false);
      setPeek(true);
      hideSoon();
    } else {
      cancelHide();
      setPinned(true);
      setPeek(false);
    }
  }

  function toggleMenu() {
    if (menuAt) return closeMenu();
    const r = nameRef.current!.getBoundingClientRect();
    setMenuAt({ top: r.bottom + 8, left: r.left });
  }

  // ---- the view actions ----
  function open(id: string) {
    if (tableId && id !== viewId) show(tableId, id); // views swap at once too
  }
  async function create(name: string, type: ViewType) {
    if (!tableId) return;
    const created = await createView.mutateAsync({ tableId, name, type }); // throws if it failed: the dialog stays
    open(created.id);
  }
  function saveName(id: string, name: string | null) {
    setRenaming(null);
    if (tableId && name) renameView.mutate({ tableId, id, name });
  }
  function duplicate(id: string) {
    if (!tableId) return;
    duplicateView.mutate(
      { tableId, id },
      {
        // airtable.com opens the copy with its name ready to be changed in the header
        onSuccess: (copy) => {
          open(copy.id);
          setRenaming({ id: copy.id, place: 'head' });
        },
      },
    );
  }
  function remove(id: string) {
    if (tableId) deleteView.mutate({ tableId, id }); // the open view? TableGate then opens the first one
  }

  return (
    <div className="view-area">
      <div className="view-bar">
        <div className="view-head">
          <button
            type="button"
            className="view-head__toggle"
            aria-label={pinned ? 'Close list of views' : 'Open list of views'}
            onClick={toggle}
            onMouseEnter={startPeek}
            onMouseLeave={leave}
          >
            <AppIcon name="List" size={16} />
          </button>
          {view && renaming?.place === 'head' && renaming.id === view.id ? (
            <ViewNameInput
              initial={view.name}
              label="rename view"
              className="view-head__input"
              onDone={(name) => saveName(view.id, name)}
            />
          ) : (
            <button
              ref={nameRef}
              type="button"
              className="view-head__name"
              aria-haspopup="true"
              aria-expanded={menuAt !== null}
              disabled={!view}
              onClick={toggleMenu}
            >
              <AppIcon name={VIEW_ICON[view?.type ?? 'grid'].icon} size={16} className={VIEW_ICON[view?.type ?? 'grid'].tone} />
              <span className="view-head__label">{view?.name}</span>
              <AppIcon name="ChevronDown" size={16} />
            </button>
          )}
        </div>
        <ViewToolbar
          tableId={tableId}
          viewId={viewId}
          viewType={view?.type ?? 'grid'}
          rowHeight={rowHeight}
          onRowHeight={setRowHeight}
        />
      </div>
      <div className="view-body">
        {/* inert while closed: its buttons and the search box can't be reached with Tab */}
        <nav
          className="view-nav"
          aria-label="Views"
          style={{ width: shown ? 280 : 0 }}
          inert={!shown}
          onMouseEnter={() => !pinned && cancelHide()}
          onMouseLeave={leave}
        >
          <ViewSidebar
            views={views}
            currentId={viewId}
            renamingId={renaming?.place === 'row' ? renaming.id : null}
            creating={createView.isPending}
            onOpen={open}
            onCreate={create}
            onRename={(id) => setRenaming({ id, place: 'row' })}
            onRenameDone={saveName}
            onDuplicate={duplicate}
            onDelete={remove}
          />
        </nav>
        <div className="view-content">
          <RowHeightContext value={rowHeight}>
            {children}
            {/* Lesson 46d: the grid lives here, not in the page. It follows the clicked table at once, and when
                the server's page arrives, the ids (= key) are the same, so it isn't drawn a second time.
                Only for a view the base really has: TableGate fixes a wrong URL first. */}
            {/* Lesson 51: a list view draws the List instead of the grid (same records, sort, filter and groups) */}
            {view && tableId && view.type === 'list' && <ListView key={view.id} tableId={tableId} viewId={view.id} />}
            {view && tableId && view.type !== 'list' && <Grid key={view.id} tableId={tableId} viewId={view.id} />}
          </RowHeightContext>
        </div>
      </div>
      {menuAt && view && (
        <ViewMenu
          variant="head"
          at={menuAt}
          anchorRef={nameRef}
          onlyView={views.length <= 1}
          onClose={closeMenu}
          // Rename from the header: in the sidebar row like airtable.com, or in the header if the sidebar is closed
          onRename={() => setRenaming({ id: view.id, place: shown ? 'row' : 'head' })}
          onDuplicate={() => duplicate(view.id)}
          onDelete={() => remove(view.id)}
        />
      )}
    </div>
  );
}