'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { BaseDetail } from '@airtable/contract';
import { useRenameBase } from '@/lib/bases/useRenameBase';
import { useStarBase } from '@/lib/bases/useStarBase';
import { AppIcon } from '@/components/ui/AppIcon';

type Props = {
  base: BaseDetail;
  anchorRef: React.RefObject<HTMLButtonElement | null>; // the name button that opened it
  onClose: (refocus: boolean) => void;
};

// "Base settings" (airtable.com: click the base name). Like Airtable: the name input has focus when it opens,
// Esc closes it and puts focus back on the name button, a click outside closes it.
// Working: rename (saved when the input loses focus or on Enter) and the star. Decorative: ⋯, Appearance,
// the base guide text. "Base guide" folds open / closed.
export function BaseSettingsPopover({ base, anchorRef, onClose }: Props) {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [guideOpen, setGuideOpen] = useState(true);
  const renameBase = useRenameBase();
  const starBase = useStarBase();
  const starred = base.starredAt !== null;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Esc and outside clicks. Closing first blurs the input, so a typed name is saved (onBlur below) before the
  // popover disappears. Clicks on the name button are left to its own onClick (which toggles), or it would close
  // here and open again straight away.
  useEffect(() => {
    function close(refocus: boolean) {
      inputRef.current?.blur();
      onClose(refocus);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') close(true);
    }
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node;
      if (boxRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      close(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose, anchorRef]);

  // Empty → the old name comes back; unchanged → no request (both our choice, same as the Home rename)
  function saveName(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name) {
      input.value = base.name;
      return;
    }
    if (name !== base.name) renameBase.mutate({ id: base.id, name });
  }

  return (
    <div ref={boxRef} className="base-settings" role="dialog" aria-labelledby={titleId}>
      <h2 className="visually-hidden" id={titleId}>Base settings for {base.name}</h2>

      <div className="base-settings__head">
        {/* uncontrolled (defaultValue): the text is only read when editing ends */}
        <input
          ref={inputRef}
          className="base-settings__name"
          aria-label="Base name"
          defaultValue={base.name}
          maxLength={255}
          onBlur={(e) => saveName(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur(); // → onBlur saves
          }}
        />
        <div className="base-settings__actions">
          <button
            type="button"
            className="base-settings__btn"
            aria-label={starred ? 'Remove from starred on the home screen' : 'Add to starred on the home screen'}
            aria-pressed={starred}
            onClick={() => starBase.mutate({ id: base.id, starred: !starred })}
          >
            <AppIcon name={starred ? 'StarFill' : 'Star'} size={16} className={starred ? 'base-star-on' : ''} />
          </button>
          <button type="button" className="base-settings__btn" aria-label="Open overflow menu" aria-haspopup="true">
            <AppIcon name="Overflow" size={16} />
          </button>
        </div>
      </div>

      <div className="base-settings__section base-settings__section--appearance">
        <button type="button" className="base-settings__toggle" aria-expanded={false}>
          <AppIcon name="ChevronDown" size={16} />
          <span className="base-settings__heading">Appearance</span>
        </button>
      </div>

      <div className="base-settings__section">
        <button
          type="button"
          className="base-settings__toggle"
          aria-expanded={guideOpen}
          onClick={() => setGuideOpen((open) => !open)}
        >
          <AppIcon name="ChevronDown" size={16} />
          <span className="base-settings__heading">Base guide</span>
        </button>
        {guideOpen && (
          <div className="base-settings__guide-box">
            <button type="button" className="base-settings__guide" aria-label="Add a base guide">
              Teammates will see this when they first open the base – add a description, goals, links, things like
              that.
            </button>
          </div>
        )}
      </div>
    </div>
  );
}