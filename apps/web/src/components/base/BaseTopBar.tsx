'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import type { BaseDetail } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';
import { BaseSettingsPopover } from './BaseSettingsPopover';
import { Skeleton } from '@/components/ui/Skeleton';

const TABS = ['Data', 'Automations', 'Interfaces', 'Forms'] as const;

// The base page's 56px top bar: a 3-column grid (left | tabs | right), like airtable.com.
// Left: the base's coloured icon + its name; clicking the name opens "Base settings" (rename + star work).
// Centre: Data is the current page (underline in the base colour); Automations / Interfaces / Forms are decorative.
// Right: Base history, Launch, Copy link, Share: all decorative (Share = lesson 52).
// base is undefined while it loads: skeletons stand in for the parts that need its name and colour.
export function BaseTopBar({ baseId, base }: { baseId: string; base: BaseDetail | undefined }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const nameRef = useRef<HTMLButtonElement>(null);
  const colorClass = base ? `base-color--${base.color}` : '';

  // useCallback: the popover's Esc / outside-click effect depends on onClose. A new function on every render
  // would make it remove and re-add its listeners each time.
  const closeSettings = useCallback((refocus: boolean) => {
    setSettingsOpen(false);
    if (refocus) nameRef.current?.focus(); // Esc → focus back on the name, like airtable.com
  }, []);

  return (
    <header className="base-topbar">
      <div className="base-topbar__left">
        {base ? (
          <>
            <span className={`base-topbar__icon ${colorClass}`}>
              <AppIcon name="AirtableMark" size={24} />
            </span>
            <button
              ref={nameRef}
              type="button"
              className="base-topbar__name"
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <span className="base-topbar__title">{base.name}</span>
              <AppIcon name="ChevronDown" size={16} />
            </button>
          </>
        ) : (
          <>
            <Skeleton width={32} height={32} />
            <Skeleton width={120} height={20} />
          </>
        )}
      </div>

      <ul className="base-topbar__tabs">
        {TABS.map((tab) => {
          const active = tab === 'Data';
          return (
            <li key={tab}>
              <Link
                className={active ? 'base-tab is-active' : 'base-tab'}
                href={active ? `/base/${baseId}` : '#'}
                aria-current={active ? 'page' : undefined}
              >
                <span className="base-tab__label">{tab}</span>
                <span className={`base-tab__line ${colorClass}`} />
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="base-topbar__right">
        <button type="button" className="base-topbar__history has-tip" aria-label="Base history">
          <AppIcon name="ClockCounterClockwise" size={16} />
          <span className="rail-tip rail-tip--below" aria-hidden="true">Base history</span>
        </button>
        <button type="button" className="base-topbar__launch">
          <AppIcon name="SidebarPlay" size={16} />
          <span>Launch</span>
        </button>
        {/* title = the browser's own tooltip, which is what airtable.com uses on this button */}
        <button type="button" className="base-topbar__copy" title="Copy link" aria-label="Copy link">
          <AppIcon name="Link" size={16} />
        </button>
        {base ? (
          <button type="button" className={`base-topbar__share ${colorClass}`}>
            Share
          </button>
        ) : (
          <Skeleton width={57} height={28} />
        )}
      </div>

      {settingsOpen && base && <BaseSettingsPopover base={base} anchorRef={nameRef} onClose={closeSettings} />}
    </header>
  );
}