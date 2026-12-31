'use client';

// The checkbox field's form (lesson 42, split out of ChoiceFieldOptions.tsx): the Style button with its grid of 7 icons
// x 10 colours, and the Default box.
import { useEffect, useRef, useState } from 'react';
import { CHECKBOX_COLORS, CHECKBOX_ICONS } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { CheckboxIcon } from './Choices';
import { useDropdown, escCloses, useBelow } from './ChoiceFieldOptions';

type CheckboxIconName = (typeof CHECKBOX_ICONS)[number];

type CheckboxColorName = (typeof CHECKBOX_COLORS)[number];

// Lesson 42: the checkbox form (measured, scratchpad base21/): "Style" = a button with the icon and a ⌄ that opens
// a 252 × 360 grid of every icon (7 across) in every colour (10 rows, green first); "Default" = a box to tick.
export function CheckboxOptions({
  options,
  onChange,
}: {
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const icon = (options.icon as CheckboxIconName | undefined) ?? 'check'; // the schema's defaults
  const color = (options.color as CheckboxColorName | undefined) ?? 'green';
  const ticked = options.defaultValue === true;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pos = useBelow(open, buttonRef);
  const [refs] = useState(() => [buttonRef, gridRef]);
  const [close] = useState(() => () => setOpen(false));
  useDropdown(open, close, refs);

  // The picked style's button gets the focus when the grid opens (ours: the keys weren't captured)
  useEffect(() => {
    if (pos) gridRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [pos]);

  return (
    <div className="field-options field-options--checkbox">
      <span className="field-options__style-label">Style</span>
      <button
        ref={buttonRef}
        type="button"
        className="field-options__style"
        aria-label="Style"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CheckboxIcon icon={icon} color={color} size={17.6} />
        <AppIcon name="ChevronDown" size={16} className="field-options__style-chevron" />
      </button>
      {open && pos && (
        <div
          ref={gridRef}
          className="checkbox-styles"
          role="radiogroup"
          aria-label="Style"
          style={pos}
          onKeyDown={escCloses(close, buttonRef)}
        >
          {CHECKBOX_COLORS.map((c) =>
            CHECKBOX_ICONS.map((i) => (
              <button
                key={`${c}-${i}`}
                type="button"
                role="radio"
                aria-checked={c === color && i === icon}
                aria-label={`${c} ${i}`}
                className="checkbox-styles__cell"
                onClick={() => {
                  onChange({ icon: i, color: c });
                  close();
                  buttonRef.current?.focus();
                }}
              >
                <CheckboxIcon icon={i} color={c} size={16} />
              </button>
            )),
          )}
        </div>
      )}
      <div className="field-options__check-default">
        <span className="field-options__small">Default</span>
        <button
          type="button"
          role="checkbox"
          aria-checked={ticked}
          aria-label="Default"
          className="field-options__check-box"
          onClick={() => onChange({ defaultValue: !ticked })}
        >
          {ticked && <CheckboxIcon icon={icon} color={color} size={16} />}
        </button>
      </div>
    </div>
  );
}
