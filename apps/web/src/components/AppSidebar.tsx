'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useBases } from '@/lib/useBases';
import { AppIcon } from './AppIcon';
import { BaseIcon } from './BaseIcon';
import { CreateBaseDialog } from './CreateBaseDialog';

// The 300px sidebar. Collapsed (by the burger in the top bar) it becomes a 47px rail of icons; hovering the
// rail slides the full panel back over the page. All of that is CSS. State here: are Starred / Workspaces folded
// open, and is the Create dialog open? Shared, Workspaces and the extras link nowhere yet (decorative).
export function AppSidebar() {
  const [starredOpen, setStarredOpen] = useState(true);
  const [workspacesOpen, setWorkspacesOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const bases = useBases(); // same cache entry as Home: starring a card updates this list at once

  // Starred bases, in the order they were starred (oldest first; ISO dates sort correctly as plain text)
  const starred = (bases.data ?? [])
    .filter((b) => b.starredAt !== null)
    .sort((a, b) => (a.starredAt ?? '').localeCompare(b.starredAt ?? ''));

  function closeCreate() {
    setCreateOpen(false);
    createButtonRef.current?.focus(); // keyboard users land back where they were
  }

  return (
    <aside className="app-sidebar">
      {/* the rail is only a picture for mouse users; screen readers use the panel */}
      <div className="app-rail" aria-hidden="true">
        <span className="app-rail__icon"><AppIcon name="House" /></span>
        <span className="app-rail__icon"><AppIcon name="Star" /></span>
        <span className="app-rail__icon"><AppIcon name="Share" /></span>
        <span className="app-rail__icon"><AppIcon name="UsersThree" /></span>
        <div className="app-divider" />
        <div className="app-rail__spacer" />
        <div className="app-divider app-divider--bottom" />
        <div className="app-rail__bottom">
          <AppIcon name="BookOpen" size={16} />
          <AppIcon name="ShoppingBagOpen" size={16} />
          <AppIcon name="Globe" size={16} />
          <span className="app-rail__plus"><AppIcon name="Plus" size={16} /></span>
        </div>
      </div>

      <div className="app-sidebar__panel">
        <nav className="app-nav" aria-label="Home page sidebar">
          <ul className="app-nav__list">
            <li>
              <Link className="app-nav__link is-active" href="/" aria-current="page">
                <AppIcon name="House" />
                <span className="app-nav__label">Home</span>
              </Link>
            </li>
            <li>
              <div className="app-nav__row">
                <a className="app-nav__rowlink" href="#">
                  <AppIcon name="Star" />
                  <span>Starred</span>
                </a>
                <div className="app-nav__actions">
                  <button
                    type="button"
                    className="app-nav__iconbtn app-nav__iconbtn--chevron"
                    aria-label={starredOpen ? 'Collapse starred items' : 'Expand starred items'}
                    aria-expanded={starredOpen}
                    onClick={() => setStarredOpen((o) => !o)}
                  >
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                </div>
              </div>
              {/* while loading: nothing (so the empty box doesn't flash before the list) */}
              {starredOpen && bases.isSuccess && (
                starred.length > 0 ? (
                  <div className="app-starred-list" role="region" aria-label="Starred">
                    {starred.map((base) => (
                      // the base page comes in lesson 28; until then the link goes nowhere
                      <a key={base.id} className="app-nav__link" href="#" aria-label={base.name}>
                        <BaseIcon name={base.name} color={base.color} nav />
                        <span className="app-starred-item__name">{base.name}</span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <div className="app-starred-empty">
                    <span className="app-starred-empty__box"><AppIcon name="Star" size={16} /></span>
                    <p>Your starred bases, interfaces, and workspaces will appear here</p>
                  </div>
                )
              )}
            </li>
            <li>
              <a className="app-nav__link" href="#">
                <AppIcon name="Share" />
                <span className="app-nav__label">Shared</span>
              </a>
            </li>
            <li>
              <div className="app-nav__row app-nav__row--workspaces">
                <a className="app-nav__rowlink" href="#">
                  <AppIcon name="UsersThree" />
                  <span>Workspaces</span>
                </a>
                <div className="app-nav__actions">
                  <button type="button" className="app-nav__iconbtn" aria-label="Create a workspace">
                    <AppIcon name="Plus" size={16} />
                  </button>
                  <button
                    type="button"
                    className="app-nav__iconbtn app-nav__iconbtn--chevron"
                    aria-label={workspacesOpen ? 'Collapse workspaces' : 'Expand workspaces'}
                    aria-expanded={workspacesOpen}
                    onClick={() => setWorkspacesOpen((o) => !o)}
                  >
                    <AppIcon name="ChevronDown" size={16} />
                  </button>
                </div>
              </div>
              {/* the workspace list comes later; folding only turns the chevron for now */}
            </li>
          </ul>

          <div className="app-nav__footer">
            <div className="app-divider" />
            <ul className="app-nav__extras">
              <li><a className="app-nav__extra" href="#"><AppIcon name="Books" size={16} /><span>Airtable Academy</span></a></li>
              <li><button type="button" className="app-nav__extra"><AppIcon name="BookOpen" size={16} /><span>Templates and apps</span></button></li>
              <li><a className="app-nav__extra" href="#"><AppIcon name="ShoppingBagOpen" size={16} /><span>Marketplace</span></a></li>
              <li><button type="button" className="app-nav__extra"><AppIcon name="UploadSimple" size={16} /><span>Import</span></button></li>
              <li>
                <button
                  ref={createButtonRef}
                  type="button"
                  className="app-create"
                  aria-haspopup="dialog"
                  aria-expanded={createOpen}
                  onClick={() => setCreateOpen(true)}
                >
                  <AppIcon name="Plus" size={16} />
                  <span>Create</span>
                </button>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      {createOpen && <CreateBaseDialog onClose={closeCreate} />}
    </aside>
  );
}