'use client';

import { Fragment, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import type { ViewType } from '@airtable/contract';
import { usePopup } from '@/lib/hooks/usePopup';

// tone = the icon's colour class (each view type has its own colour on airtable.com); team = the "Team" plan pill
type Item = { icon: IconName; label: string; tone?: string; team?: boolean; type?: ViewType };

// airtable.com's order, dividers between the groups. "Grid" (lesson 30b) and "List" (lesson 51) open the Create
// new view dialog; the other view types are decorative (they only close the menu).
const GROUPS: Item[][] = [
  [
    { icon: 'GridFeature', label: 'Grid', tone: 'grid', type: 'grid' },
    { icon: 'CalendarFeature', label: 'Calendar', tone: 'calendar' },
    { icon: 'GalleryFeature', label: 'Gallery', tone: 'gallery' },
    { icon: 'KanbanFeature', label: 'Kanban', tone: 'kanban' },
    { icon: 'TimelineFeature', label: 'Timeline', tone: 'timeline', team: true },
    { icon: 'ListFeature', label: 'List', tone: 'list', type: 'list' },
    { icon: 'Gantt', label: 'Gantt', tone: 'gantt', team: true },
  ],
  [{ icon: 'Form', label: 'Form', tone: 'form' }],
  [{ icon: 'RowsPlusBottom', label: 'Section', team: true }],
];

// "Create new..." menu (airtable.com: role=menu, 240 wide, padding 12, to the right of the button). Same look as
// the base ⋯ menu (lesson 22), so it reuses .base-menu. Focus stays on the button; ↓ / ↑ move into the items.
export function ViewCreateMenu({
  at,
  anchorRef,
  onClose,
  onPick,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onPick: (type: ViewType) => void; // a view type that works: the dialog opens for it
}) {
  const menuRef = useRef<HTMLUListElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  return createPortal(
    <ul ref={menuRef} className="base-menu" role="menu" aria-label="Create new..." style={{ top: at.top, left: at.left }}>
      {GROUPS.map((group, g) => (
        <Fragment key={g}>
          {g > 0 && <li className="base-menu__divider" role="separator" />}
          {group.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className="base-menu__item"
                onClick={() => (item.type ? onPick(item.type) : onClose())}
              >
                <AppIcon name={item.icon} size={16} className={item.tone ? `view-icon--${item.tone}` : ''} />
                {/* .table-menu__label (lesson 29): fills the row, cuts a long label with … */}
                <span className="table-menu__label">
                  {item.label}
                  {item.team && (
                    <span className="view-team-pill">
                      <AppIcon name="AirtablePlusFill" size={12} />
                      Team
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </Fragment>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}