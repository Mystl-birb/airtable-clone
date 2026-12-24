'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon, type IconName } from './AppIcon';
import { usePopup } from '@/lib/usePopup';

// One row of "Add from other sources". icon = a sprite icon; logo = one of airtable.com's colour logos
// (Google Calendar, Sheets, Excel, Salesforce are <img>s there: not captured yet, so an empty 16px slot until
// lesson 33, which builds the CSV import). pill = a plan badge on the right.
type Source = { label: string; icon?: IconName; logo?: true; mark?: true; pill?: 'business'; more?: true };

const SOURCES: Source[] = [
  { label: 'Airtable base', mark: true },
  { label: 'CSV file', icon: 'FileCsv' },
  { label: 'Google Calendar', logo: true },
  { label: 'Google Sheets', logo: true },
  { label: 'Microsoft Excel', logo: true },
  { label: 'Salesforce', logo: true, pill: 'business' },
  { label: '26 more sources...', icon: 'BookOpen', more: true },
];

// "+ Add or import" (airtable.com: role=menu, 280 wide, padding 8, 8px under the button, left edges lined up).
// Focus starts on "Start from scratch", the only working item in lesson 29a: it creates "Table N" at once
// and opens the name popover. Everything else only closes the menu for now.
export function AddTableMenu({
  at,
  anchorRef,
  onClose,
  onStartFromScratch,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onStartFromScratch: () => void;
}) {
  const menuRef = useRef<HTMLUListElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose, itemSelector: '[role="menuitem"]' });

  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  return createPortal(
    <ul
      ref={menuRef}
      className="base-menu add-menu"
      role="menu"
      aria-label="Add or import table"
      style={{ top: at.top, left: at.left }}
    >
      <li role="presentation" className="add-menu__section add-menu__section--first">
        Add a blank table
      </li>
      <li role="none">
        <button
          ref={firstRef}
          type="button"
          role="menuitem"
          className="base-menu__item"
          onClick={() => {
            onClose();
            onStartFromScratch();
          }}
        >
          <span className="table-menu__label">Start from scratch</span>
        </button>
      </li>
      <li className="base-menu__divider" role="separator" />
      <li role="presentation" className="add-menu__section">
        Build with Omni
      </li>
      <li role="none">
        <button type="button" role="menuitem" tabIndex={-1} className="base-menu__item" onClick={onClose}>
          <span className="table-menu__label">New table</span>
        </button>
      </li>
      <li role="none">
        <button type="button" role="menuitem" tabIndex={-1} className="base-menu__item" onClick={onClose}>
          <span className="table-menu__label">New table with web data</span>
          <span className="add-menu__pill add-menu__pill--beta">Beta</span>
        </button>
      </li>
      <li className="base-menu__divider" role="separator" />
      <li role="presentation" className="add-menu__section">
        Add from other sources
      </li>
      {SOURCES.map((s) => (
        <li key={s.label} role="none">
          <button type="button" role="menuitem" tabIndex={-1} className="base-menu__item" onClick={onClose}>
            {s.icon && <AppIcon name={s.icon} size={16} />}
            {s.mark && <AppIcon name="AirtableMark" size={16} className="add-menu__mark" />}
            {s.logo && <span className="add-menu__logo" aria-hidden="true" />}
            <span className="table-menu__label">{s.label}</span>
            {s.pill && (
              <span className="add-menu__pill add-menu__pill--business">
                <AppIcon name="AirtablePlusFill" size={12} />
                Business
              </span>
            )}
            {s.more && <AppIcon name="ChevronRight" size={16} className="table-menu__more" />}
          </button>
        </li>
      ))}
    </ul>,
    document.querySelector('.app') ?? document.body,
  );
}