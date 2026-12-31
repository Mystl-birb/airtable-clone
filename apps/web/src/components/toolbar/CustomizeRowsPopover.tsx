'use client';

import { useState } from 'react';
import type { FieldSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { Popover, type Common } from './ToolbarPopups';
import { FIELD_ICON } from '@/lib/format/fieldIcons';

// Lesson 51: the List toolbar's "Customize rows" (measured, scratchpad base35 w091-w108): 525 wide, padding 16, two
// sections, each a grey label + note on the left (164 wide, 64 to the right of it) and its control on the right:
// - Prefix field: "No prefix field" ⌄ (a checkbox, select or user field drawn in front of the first field);
//   decorative here for now;
// - Visible fields: "Find a field" + every field with a small switch (on = shown in the list). The view's hidden
//   fields (lesson 45), so the switches here and Hide fields in a grid of the same view mean the same thing. The
//   primary field is in the list too (measured), its switch stays on (ours: it can't be hidden).
export function CustomizeRowsPopover({
  fields,
  hidden,
  onShowOrHide,
  ...common
}: Common & {
  fields: FieldSummary[]; // in the view's order, primary first
  hidden: Set<string>;
  onShowOrHide: (fieldIds: string[], hide: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? fields.filter((f) => f.name.toLowerCase().includes(q)) : fields;

  return (
    <Popover {...common} className="rows-pop" label="Customize rows">
      <div className="rows-pop__section rows-pop__section--first">
        <div className="rows-pop__about">
          <p className="rows-pop__label">Prefix field</p>
          <p className="rows-pop__note">Add a checkbox, select, or user field in front of the first field of each row.</p>
        </div>
        <div className="rows-pop__control">
          <button type="button" className="rows-pop__select" aria-haspopup="listbox" aria-expanded={false}>
            <span className="rows-pop__select-label">No prefix field</span>
            <AppIcon name="ChevronDown" size={16} />
          </button>
        </div>
      </div>
      <div className="rows-pop__section">
        <div className="rows-pop__about">
          <p className="rows-pop__label">Visible fields</p>
          <p className="rows-pop__note">Choose which fields to show for each row.</p>
        </div>
        <div className="rows-pop__control">
          <div className="rows-pop__fields">
            <div className="rows-pop__search">
              <AppIcon name="MagnifyingGlass" size={16} className="rows-pop__search-icon" />
              <input
                className="rows-pop__input"
                aria-label="Find a field"
                placeholder="Find a field"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <ul className="rows-pop__list light-scrollbar">
              {shown.map((f) => {
                const on = f.isPrimary || !hidden.has(f.id);
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      className="rows-pop__row"
                      onClick={() => !f.isPrimary && onShowOrHide([f.id], on)}
                    >
                      <span className={on ? 'rows-pop__switch is-on' : 'rows-pop__switch'}>
                        <span className="rows-pop__knob" />
                      </span>
                      <AppIcon name={FIELD_ICON[f.type]} size={16} className="rows-pop__icon" />
                      <span className="rows-pop__name" title={f.name}>
                        {f.name}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!shown.length && <li className="hide-pop__empty">No fields found</li>}
            </ul>
          </div>
        </div>
      </div>
    </Popover>
  );
}
