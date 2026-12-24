import type { BaseColor } from '@airtable/contract';

// The coloured square with the base's first two letters ("Un" for "Untitled Base").
// 56px on cards, 24px (small) in the list view. Colours: .base-color--* in globals.css.
export function BaseIcon({ name, color, small = false }: { name: string; color: BaseColor; small?: boolean }) {
  return (
    <span className={`base-icon${small ? ' base-icon--small' : ''} base-color--${color}`} aria-hidden="true">
      {name.slice(0, 2)}
    </span>
  );
}