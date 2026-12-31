import type { BaseColor } from '@airtable/contract';

// The coloured square with the base's first two letters ("Un" for "Untitled Base").
// 56px on cards, 24px (small) in the list view, 28px (nav) in the sidebar's Starred list, 40px (search) in the
// top-bar search results.
// Colours: .base-color--* in globals.css.
export function BaseIcon({
  name,
  color,
  small = false,
  nav = false,
  search = false,
}: {
  name: string;
  color: BaseColor;
  small?: boolean;
  nav?: boolean;
  search?: boolean;
}) {
  const size = small ? ' base-icon--small' : nav ? ' base-icon--nav' : search ? ' base-icon--search' : '';
  return (
    <span className={`base-icon${size} base-color--${color}`} aria-hidden="true">
      {name.slice(0, 2)}
    </span>
  );
}