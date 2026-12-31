'use client';

import { useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { ImportFieldType } from '@airtable/contract';
import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { usePopup } from '@/lib/hooks/usePopup';

// Lesson 33c-3: the ⌄ menu of one preview column (measured on airtable.com, scratchpad base12/ w109 / w155 / w236).
// Under the column header: the field's name (focused; typing renames the column at once), then a box with a
// "Find a field" filter and the field types: first the ones this column's values fit, then the others greyed (.5)
// with a "This field cannot be converted into a …" tooltip. At the bottom: the primary field note, or "Use as
// primary field". Types we don't have (rich text, selects, duration, currency, rating, percent, link) are listed
// like airtable.com lists them but do nothing (decorative).

type TypeOption = {
  label: string;
  icon: IconName;
  type?: ImportFieldType; // the type it sets; missing = decorative
  desc: string; // the tooltip's second line ('' = none)
  notPrimary?: true; // airtable.com doesn't offer it for the primary field
  fitsLike?: 'number'; // decorative: allowed when Number is (seen on airtable.com: Score's list)
};

// airtable.com's order. Descriptions = its tooltips, except the ones marked ours (not hovered in the capture).
const TYPE_OPTIONS: TypeOption[] = [
  { label: 'Single line text', icon: 'TextAlt', type: 'singleLineText', desc: 'Enter text, or prefill each new cell with a default value.' },
  { label: 'Long text', icon: 'Paragraph', type: 'multilineText', desc: 'Enter multiple lines of text.' },
  { label: 'Long text with rich text formatting', icon: 'RichText', desc: 'Enter multiple lines of text.', notPrimary: true },
  { label: 'Checkbox', icon: 'CheckSquare', type: 'checkbox', desc: 'Check or uncheck to indicate status.', notPrimary: true }, // desc ours
  { label: 'Multiple select', icon: 'Multiselect', desc: 'Select one or more predefined options in a list.', notPrimary: true },
  { label: 'Single select', icon: 'CaretCircleDown', desc: 'Select one predefined option from a list, or prefill each new cell with a default option.', notPrimary: true },
  { label: 'Date', icon: 'CalendarBlank', type: 'date', desc: 'Enter a date (e.g. 11/12/2023) or choose one from a calendar.' },
  { label: 'Number', icon: 'HashStraight', type: 'number', desc: 'Enter a number, or prefill each new cell with a default value.' }, // desc ours
  { label: 'Phone number', icon: 'Phone', type: 'phoneNumber', desc: 'Enter a telephone number (e.g. (415) 555-9876).' },
  { label: 'URL', icon: 'Link', type: 'url', desc: 'Enter a URL (e.g. airtable.com or https://airtable.com/universe).' },
  { label: 'Email', icon: 'EnvelopeSimple', type: 'email', desc: 'Enter an email address (e.g. name@example.com).' }, // example ours
  { label: 'Duration', icon: 'Clock', desc: 'Enter a duration of time in hours, minutes or seconds (e.g. 1:23).', fitsLike: 'number' },
  { label: 'Currency', icon: 'CurrencyDollarSimple', desc: 'Enter a monetary amount, or prefill each new cell with a default value.', fitsLike: 'number' },
  { label: 'Rating', icon: 'Star', desc: 'Add a rating on a predefined scale.', notPrimary: true, fitsLike: 'number' },
  { label: 'Percent', icon: 'Percent', desc: 'Enter a percentage, or prefill each new cell with a default value.', fitsLike: 'number' },
  { label: 'Link to another record', icon: 'ArrowRightList', desc: '', notPrimary: true, fitsLike: 'number' },
];

export type FieldMenuColumn = {
  name: string;
  type: ImportFieldType;
  allowed: ImportFieldType[];
  isPrimary: boolean;
};

export function CsvImportFieldMenu({
  at,
  anchorRef,
  column,
  onRename,
  onType,
  onMakePrimary,
  onClose,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  column: FieldMenuColumn;
  onRename: (name: string) => void;
  onType: (type: ImportFieldType) => void;
  onMakePrimary: () => void;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [tip, setTip] = useState<{ option: TypeOption; fits: boolean; top: number } | null>(null);
  usePopup({ popupRef: menuRef, anchorRef, onClose });

  const fits = (option: TypeOption) =>
    option.type ? column.allowed.includes(option.type) : option.fitsLike ? column.allowed.includes('number') : true;
  const options = TYPE_OPTIONS.filter((o) => !(column.isPrimary && o.notPrimary));
  // The ones that fit first, then the rest; each group keeps airtable.com's order. The filter matches the label.
  const q = query.trim().toLowerCase();
  const shown = [...options.filter(fits), ...options.filter((o) => !fits(o))].filter((o) =>
    o.label.toLowerCase().includes(q),
  );

  function pick(option: TypeOption) {
    if (!option.type || !fits(option)) return; // decorative, or the values don't fit
    onType(option.type);
    onClose(); // ours: the capture never picked a type
  }

  // The tooltip sits 8px right of the menu, centred on the row under the pointer
  function showTip(option: TypeOption, row: HTMLElement) {
    const r = row.getBoundingClientRect();
    setTip({ option, fits: fits(option), top: r.top + r.height / 2 });
  }

  const menuRight = at.left + 332;

  return createPortal(
    <>
      <div
        ref={menuRef}
        className="csv-field-menu"
        role="dialog"
        aria-label={`${column.name} field settings`}
        style={{ top: at.top, left: at.left }}
      >
        <div className="csv-field-menu__name">
          <input
            autoFocus
            className="csv-field-menu__input"
            aria-label="Field name"
            value={column.name}
            onChange={(e) => onRename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onClose(); // ours
            }}
          />
        </div>

        <div className="csv-field-menu__types">
          <div className="csv-field-menu__search">
            <input
              className="csv-field-menu__find"
              placeholder="Find a field"
              aria-label="Find a field type"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div
            className={`csv-field-menu__list${column.isPrimary ? ' csv-field-menu__list--primary' : ''}`}
            onScroll={() => setTip(null)}
          >
            {shown.map((option) => {
              const ok = fits(option);
              const current = option.type === column.type;
              return (
                <div
                  key={option.label}
                  className={`csv-field-menu__option${current ? ' is-current' : ''}${ok ? '' : ' is-disabled'}`}
                  role="button"
                  tabIndex={0}
                  aria-disabled={!ok || undefined}
                  aria-pressed={current}
                  onClick={() => pick(option)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pick(option);
                    }
                  }}
                  onMouseEnter={(e) => showTip(option, e.currentTarget)}
                  onMouseLeave={() => setTip(null)}
                  onFocus={(e) => showTip(option, e.currentTarget)}
                  onBlur={() => setTip(null)}
                >
                  <AppIcon name={option.icon} size={16} />
                  <span className="csv-field-menu__label">{option.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {column.isPrimary ? (
          <div className="csv-field-menu__note">
            <AppIcon name="Lock" size={16} />
            <p>
              This is the table&rsquo;s{' '}
              <a href="#" onClick={(e) => e.preventDefault()}>
                primary field
              </a>
              . The name is meant to be a short, unique representation of each record in your table.
            </p>
          </div>
        ) : column.type === 'checkbox' ? (
          <p className="csv-field-menu__cant">
            Checkbox fields can&apos;t be used as the primary field
            <a href="#" aria-label="About the primary field" onClick={(e) => e.preventDefault()}>
              <AppIcon name="Question" size={16} />
            </a>
          </p>
        ) : (
          <div className="csv-field-menu__primary">
            <button type="button" onClick={onMakePrimary}>
              Use as primary field
            </button>
          </div>
        )}
      </div>

      {tip && (
        <div className="csv-field-tip" role="tooltip" style={{ top: tip.top, left: menuRight + 8 }}>
          {tip.fits ? (
            <>
              <div className="csv-field-tip__title">{tip.option.label}</div>
              {tip.option.desc && (
                <div className="csv-field-tip__desc">
                  {column.isPrimary && tip.option.type === 'singleLineText' ? 'Enter text.' : tip.option.desc}
                </div>
              )}
            </>
          ) : (
            <div className="csv-field-tip__title">This field cannot be converted into a {tip.option.label}</div>
          )}
        </div>
      )}
    </>,
    document.querySelector('.app') ?? document.body,
  );
}