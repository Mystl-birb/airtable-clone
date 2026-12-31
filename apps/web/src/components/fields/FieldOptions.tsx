'use client';

import { useState } from 'react';
import {
  fieldOptionsSchemas,
  formatNumber,
  type CreatableFieldType,
  type NUMBER_ABBREVIATIONS,
  type NUMBER_SEPARATORS,
} from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { CheckboxOptions } from './CheckboxFieldOptions';
import { SelectOptions } from './ChoiceFieldOptions';
import { DateFieldOptions } from './DateFieldOptions';
import { OptionSelect, type SelectOption } from '@/components/ui/OptionSelect';
import { UserFieldOptions } from './UserFieldOptions';

type NumberOptions = ReturnType<(typeof fieldOptionsSchemas)['number']['parse']>;

// The on / off switch (measured): a 19.2 × 12 pill, blue when on, grey when off, an 8px white knob at its end.
// inline: only as wide as its text ("Allow negative numbers"); otherwise the full row ("Show thousands separator").
export function Toggle({
  checked,
  onChange,
  children,
  inline,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  inline?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={inline ? 'toggle toggle--inline' : 'toggle'}
      onClick={() => onChange(!checked)}
    >
      <span className={checked ? 'toggle__pill is-on' : 'toggle__pill'}>
        <span className="toggle__knob" />
      </span>
      <span className="toggle__label">{children}</span>
    </button>
  );
}

// The lists of the number form, in airtable.com's order (measured). hint = the grey text on the right.
const DECIMALS: SelectOption<number>[] = Array.from({ length: 9 }, (_, n) => ({
  value: n,
  label: String(n),
  hint: n ? '1.' + '0'.repeat(n) : '1', // 0 → "1", 2 → "1.00"
}));
const SEPARATORS: SelectOption<(typeof NUMBER_SEPARATORS)[number]>[] = [
  { value: 'local', label: 'Local', hint: '1,000,000.00' },
  { value: 'commaPeriod', label: 'Comma, period', hint: '1,000,000.00' },
  { value: 'periodComma', label: 'Period, comma', hint: '1.000.000,00' },
  { value: 'spaceComma', label: 'Space, comma', hint: '1 000 000,00' },
  { value: 'spacePeriod', label: 'Space, period', hint: '1 000 000.00' },
];
// airtable.com's list had only Thousand / Million / Billion; "None" is ours, so the choice can be undone
const ABBREVIATIONS: SelectOption<(typeof NUMBER_ABBREVIATIONS)[number]>[] = [
  { value: 'none', label: 'None' },
  { value: 'thousand', label: 'Thousand', hint: 'K' },
  { value: 'million', label: 'Million', hint: 'M' },
  { value: 'billion', label: 'Billion', hint: 'B' },
];
// Presets: the labels are measured; what each one sets is ours (read from the label: 4 decimals / a plain
// integer / millions with 1 decimal). Picking one fills the settings below; the button keeps "Select a preset".
const PRESETS: { label: string; set: Partial<NumberOptions> }[] = [
  { label: '1.2345', set: { precision: 4, showThousandsSeparator: true, abbreviation: 'none' } },
  { label: '3456', set: { precision: 0, showThousandsSeparator: false, abbreviation: 'none' } },
  { label: '34.0M', set: { precision: 1, showThousandsSeparator: true, abbreviation: 'million' } },
];
// The number under the settings: 3456 (measured "Example: 3,456.0"), 34000 with Thousand (measured "34.0K");
// the million / billion ones are ours, picked the same way.
const EXAMPLE = { none: 3456, thousand: 34_000, million: 34_000_000, billion: 34_000_000_000 };

// Typing in a number box: digits, one ".", and a leading "-" only if negatives are allowed
export function numberTyping(text: string, allowNegative: boolean) {
  return (allowNegative ? /^-?\d*(\.\d*)?$/ : /^\d*(\.\d*)?$/).test(text);
}

// Lesson 41: the settings part of the "Create field" form, one per type (types without settings show nothing).
// options = what the form will send (only what the user changed; the API's schema fills in the rest), so the
// number form reads its values through the schema to show the defaults (1 decimal, separator on...).
// defaultText = the Default box's text, kept as text so "1." can be typed; AddFieldPopup turns it into a value.
export function FieldOptions({
  tableId,
  type,
  options,
  onChange,
  defaultText,
  onDefaultText,
}: {
  tableId: string; // lesson 44b: the User form lists the table's users
  type: CreatableFieldType;
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  defaultText: string;
  onDefaultText: (text: string) => void;
}) {
  const [richText, setRichText] = useState(false); // decorative: rich text isn't built (ours)

  if (type === 'singleLineText') {
    return (
      <div className="field-options">
        <label className="field-options__text-default">
          <span className="field-options__small">Default</span>
          <input
            className="field-options__input"
            placeholder="Enter default value (optional)"
            value={defaultText}
            onChange={(e) => onDefaultText(e.target.value)}
          />
        </label>
      </div>
    );
  }

  if (type === 'multilineText') {
    return (
      <div className="field-options">
        <h2 className="field-options__heading">Formatting</h2>
        <div className="field-options__rich">
          <button
            type="button"
            role="checkbox"
            aria-checked={richText}
            className="toggle toggle--rich"
            onClick={() => setRichText(!richText)}
          >
            <span className={richText ? 'toggle__pill is-on' : 'toggle__pill'}>
              <span className="toggle__knob" />
            </span>
            <span className="toggle__label">Enable rich text formatting</span>
          </button>
          {/* a help link on airtable.com: decorative (pages we don't build) */}
          <span className="field-options__help" title="Formatting rich text in the long text field">
            <AppIcon name="Question" size={16} />
          </span>
        </div>
      </div>
    );
  }

  // Lesson 42
  if (type === 'checkbox') return <CheckboxOptions options={options} onChange={onChange} />;
  if (type === 'singleSelect') return <SelectOptions options={options} onChange={onChange} />;
  if (type === 'multipleSelects') return <SelectOptions multiple options={options} onChange={onChange} />; // 44b
  if (type === 'date') return <DateFieldOptions options={options} onChange={onChange} />; // lesson 43
  // Lesson 44b
  if (type === 'createdTime') return <DateFieldOptions createdTime options={options} onChange={onChange} />;
  if (type === 'singleCollaborator') return <UserFieldOptions tableId={tableId} options={options} onChange={onChange} />;
  if (type === 'multipleAttachments') {
    // Format "Files" + its note (measured). The list's other formats weren't captured: the button opens nothing (ours)
    return (
      <div className="field-options">
        <h2 className="field-options__heading">Format</h2>
        <button type="button" className="option-select__button attach-options__format" aria-haspopup="listbox">
          <span className="option-select__value attach-options__value">
            <AppIcon name="CarouselElementFeature" size={16} />
            Files
          </span>
          <AppIcon name="ChevronDown" size={16} className="option-select__chevron" />
        </button>
        <p className="attach-options__note">View and comment on individual files.</p>
      </div>
    );
  }

  if (type !== 'number') return null;

  const num = fieldOptionsSchemas.number.parse(options); // what's not set yet → its default
  return (
    <div className="field-options field-options--scroll">
      <div className="field-options__number">
        <h2 className="field-options__heading">Formatting</h2>
        <div className="field-options__block">
          <OptionSelect
            label="Presets"
            value={null}
            placeholder="Select a preset"
            options={PRESETS.map((p) => ({ value: p.label, label: p.label }))}
            onChange={(label) => onChange(PRESETS.find((p) => p.label === label)!.set)}
          />
        </div>
        <div className="field-options__block">
          <OptionSelect
            label="Decimal places"
            value={num.precision}
            options={DECIMALS}
            onChange={(precision) => onChange({ precision })}
          />
        </div>
        <div className="field-options__block field-options__block--tight">
          <OptionSelect
            label="Thousands and decimal separators"
            value={num.separators}
            options={SEPARATORS}
            onChange={(separators) => onChange({ separators })}
          />
        </div>
        <div className="field-options__block">
          <Toggle
            checked={num.showThousandsSeparator}
            onChange={(showThousandsSeparator) => onChange({ showThousandsSeparator })}
          >
            Show thousands separator
          </Toggle>
        </div>
        <div className="field-options__block field-options__block--abbr">
          <OptionSelect
            label="Large number abbreviation"
            value={num.abbreviation}
            options={ABBREVIATIONS}
            onChange={(abbreviation) => onChange({ abbreviation })}
          />
        </div>
        <Toggle
          inline
          checked={num.allowNegative}
          onChange={(allowNegative) => {
            onChange({ allowNegative });
            // turned off: a "-" already typed in Default goes (ours)
            if (!allowNegative && defaultText.startsWith('-')) onDefaultText(defaultText.slice(1));
          }}
        >
          Allow negative numbers
        </Toggle>
        <p className="field-options__example">Example: {formatNumber(EXAMPLE[num.abbreviation], num)}</p>
      </div>
      <div className="field-options__default">
        <h2 className="field-options__heading">Default</h2>
        <input
          className="field-options__input"
          aria-label="Default"
          placeholder="Enter default number (optional)" // ours: not captured
          inputMode="decimal"
          value={defaultText}
          onChange={(e) => {
            if (numberTyping(e.target.value, num.allowNegative)) onDefaultText(e.target.value);
          }}
        />
      </div>
    </div>
  );
}
