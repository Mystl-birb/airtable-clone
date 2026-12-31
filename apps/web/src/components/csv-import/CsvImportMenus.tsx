'use client';

import { useRef, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

// Lesson 33c-3: the two small menus under the preview grid (measured on airtable.com, scratchpad base12/ w039 + w072).
// Both: fixed, padding 12, radius 6, --elev-high; Esc / a click outside closes them (usePopup).

// Space / Enter act like a click on our role=button rows (ours: airtable.com's rows are divs with role=button)
function onButtonKey(e: KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

function Tick({ on, muted = false }: { on: boolean; muted?: boolean }) {
  return (
    <span className={`csv-tick${on ? ' is-on' : ''}${muted ? ' is-muted' : ''}`} aria-hidden="true">
      {on && <AppIcon name="Check" size={16} />}
    </span>
  );
}

// "All Fields ⌄" (opens ABOVE its button, 8px up): a tick for all, a line, then the primary field (always imported:
// ticked and greyed, "Primary field" under it) and one tick per other column. Unticked = that column isn't imported.
export function ImportFieldsMenu({
  at,
  anchorRef,
  fields,
  onToggle,
  onToggleAll,
  onClose,
}: {
  at: { bottom: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  fields: { column: number; name: string; included: boolean; isPrimary: boolean }[];
  onToggle: (column: number) => void;
  onToggleAll: () => void;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose });
  const all = fields.every((f) => f.included);
  const [primary] = fields.filter((f) => f.isPrimary);
  const others = fields.filter((f) => !f.isPrimary);

  return createPortal(
    <div
      ref={menuRef}
      className="csv-menu csv-fields-menu"
      role="dialog"
      aria-label="Fields to import"
      style={{ bottom: at.bottom, left: at.left }}
    >
      <div className="csv-fields-menu__all">
        <div
          className="csv-fields-menu__row"
          role="button"
          tabIndex={0}
          aria-pressed={all}
          onClick={onToggleAll}
          onKeyDown={(e) => onButtonKey(e, onToggleAll)}
        >
          <Tick on={all} muted={!all} />
          All Fields
        </div>
      </div>
      <div className="csv-fields-menu__list">
        {primary && (
          <div className="csv-fields-menu__primary">
            <Tick on />
            <div>
              <div className="csv-fields-menu__name">{primary.name}</div>
              <div className="csv-fields-menu__sub">Primary field</div>
            </div>
          </div>
        )}
        <ul role="listbox" aria-label="Fields" aria-multiselectable="true">
          {others.map((f) => (
            <li
              key={f.column}
              className="csv-fields-menu__row"
              role="option"
              aria-selected={f.included}
              tabIndex={0}
              onClick={() => onToggle(f.column)}
              onKeyDown={(e) => onButtonKey(e, () => onToggle(f.column))}
            >
              <Tick on={f.included} />
              {f.name}
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

// "Other settings ⌄" (opens BELOW its button, 8px down, right edges lined up): two switches
export function ImportSettingsMenu({
  at,
  anchorRef,
  autoTypes,
  useHeaderRow,
  onAutoTypes,
  onUseHeaderRow,
  onClose,
}: {
  at: { top: number; right: number };
  anchorRef: RefObject<HTMLElement | null>;
  autoTypes: boolean;
  useHeaderRow: boolean;
  onAutoTypes: (on: boolean) => void;
  onUseHeaderRow: (on: boolean) => void;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose });
  const rows = [
    { label: 'Auto-select field types', on: autoTypes, set: onAutoTypes },
    { label: 'Use first row as headers', on: useHeaderRow, set: onUseHeaderRow },
  ];

  return createPortal(
    <div
      ref={menuRef}
      className="csv-menu csv-settings-menu"
      role="dialog"
      aria-label="Other settings"
      style={{ top: at.top, right: at.right }}
    >
      {rows.map((row) => (
        <div
          key={row.label}
          className="csv-settings-menu__row"
          role="switch"
          aria-checked={row.on}
          tabIndex={0}
          onClick={() => row.set(!row.on)}
          onKeyDown={(e) => onButtonKey(e, () => row.set(!row.on))}
        >
          <span className={`csv-switch${row.on ? ' is-on' : ''}`} aria-hidden="true">
            <span className="csv-switch__knob" />
          </span>
          {row.label}
        </div>
      ))}
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}