// What the Add-field menu lists (lesson 40, split out of AddFieldPopup.tsx): the standard field types (KINDS, in
// airtable.com's order), the field agents (decorative), each type's description under the form, the types without the
// agent bar, and kindOf / defaultTextOf for the edit mode.
import type { CreatableFieldType, FieldSummary } from '@airtable/contract';
import type { IconName } from '@/components/ui/AppIcon';

// One row of airtable.com's "Standard fields" list (lesson 40 capture, in its order). type = the FieldType it
// creates; rows without one are field types we don't build: they look the same but do nothing (ours).
// more: "Link to another record" has a › (it opens a table list on airtable.com).
export type Kind = { label: string; icon: IconName; type?: CreatableFieldType; more?: boolean };

export const KINDS: Kind[] = [
  { label: 'Link to another record', icon: 'ArrowRightList', more: true },
  { label: 'Single line text', icon: 'TextAlt', type: 'singleLineText' },
  { label: 'Long text', icon: 'Paragraph', type: 'multilineText' },
  { label: 'Attachment', icon: 'File', type: 'multipleAttachments' },
  { label: 'Checkbox', icon: 'CheckSquare', type: 'checkbox' },
  { label: 'Multiple select', icon: 'Multiselect', type: 'multipleSelects' },
  { label: 'Single select', icon: 'CaretCircleDown', type: 'singleSelect' },
  { label: 'User', icon: 'User', type: 'singleCollaborator' },
  { label: 'Date', icon: 'CalendarBlank', type: 'date' },
  { label: 'Phone number', icon: 'Phone', type: 'phoneNumber' },
  { label: 'Email', icon: 'EnvelopeSimple', type: 'email' },
  { label: 'URL', icon: 'Link', type: 'url' },
  { label: 'Number', icon: 'HashStraight', type: 'number' },
  { label: 'Currency', icon: 'CurrencyDollarSimple' },
  { label: 'Percent', icon: 'Percent' },
  { label: 'Duration', icon: 'Clock' },
  { label: 'Rating', icon: 'Star' },
  { label: 'Formula', icon: 'Formula' },
  { label: 'Rollup', icon: 'Spiral' },
  { label: 'Count', icon: 'Calculator' },
  { label: 'Lookup', icon: 'Lookup' },
  { label: 'Created time', icon: 'CalendarBlankLightning', type: 'createdTime' },
  { label: 'Last modified time', icon: 'CalendarBlankLightning' },
  { label: 'Created by', icon: 'UserLightning' },
  { label: 'Last modified by', icon: 'UserLightning' },
  { label: 'Autonumber', icon: 'Autonumber' },
  { label: 'Barcode', icon: 'Barcode' },
  { label: 'Button', icon: 'Cursor' }, // its label was cut off in the dump: the Cursor icon is Airtable's Button field
];

// "Field agents" (AI fields, not built: decorative). Each icon has its own colour, read from the screenshot's pixels.
// hover = the tile's background on hover, a pale version of its colour (measured); the last two hover grey.
export const AGENTS: { label: string; icon: IconName; color?: string; hover?: string }[] = [
  { label: 'Analyze attachment', icon: 'File', color: 'rgb(4, 138, 14)', hover: 'rgb(230, 252, 232)' },
  { label: 'Research companies', icon: 'Buildings', color: 'rgb(22, 110, 225)', hover: 'rgb(227, 250, 253)' },
  { label: 'Find image from web', icon: 'ImageGlobe', color: 'rgb(255, 186, 5)', hover: 'rgb(255, 246, 221)' },
  { label: 'Generate image', icon: 'Image', color: 'rgb(213, 68, 1)', hover: 'rgb(255, 236, 227)' },
  { label: 'Deep match', icon: 'ArrowRightList', color: 'rgb(1, 221, 213)', hover: 'rgb(228, 251, 251)' },
  { label: 'Generate content', icon: 'LightbulbFilament', color: 'rgb(127, 60, 239)', hover: 'rgb(252, 243, 255)' },
  { label: 'Create custom agent', icon: 'AiAgent', color: 'rgb(99, 73, 141)' },
  { label: 'Browse catalog', icon: 'SquaresFour' },
];

// The line under the type in the form: measured for these three; the other types show none until their lessons
export const DESCRIPTIONS: Partial<Record<CreatableFieldType, string>> = {
  singleLineText: 'Enter text, or prefill each new cell with a default value.',
  multilineText: 'Enter multiple lines of text.', // lesson 41
  number: 'Enter a number, or prefill each new cell with a default value.',
  checkbox: 'Check or uncheck to indicate status.', // lesson 42
  singleSelect: 'Select one predefined option from a list, or prefill each new cell with a default option.',
  date: 'Enter a date (e.g. 11/12/2023) or choose one from a calendar.', // lesson 43
  // lesson 44b (measured, scratchpad base24/), except email (not shown in the capture: ours, written like the others)
  singleCollaborator: 'Add an Airtable user to a record.',
  multipleAttachments: 'Add images, documents, or other files to be viewed or downloaded.',
  phoneNumber: 'Enter a telephone number (e.g. (415) 555-9876).',
  url: 'Enter a URL (e.g. airtable.com or https://airtable.com/universe).',
  email: 'Enter an email address (e.g. andrew@example.com).',
  createdTime: 'See the date and time each record was created.',
  multipleSelects: 'Select one or more predefined options in a list.', // measured (base24/ w306)
};

// The forms WITHOUT the "Automate this field with an agent" bar under the buttons (measured: checkbox, date; text,
// number and single select have it). Lesson 44b (measured): none on user, attachment (its promo box is a dismissible
// banner: skipped), phone, URL, created time; email ours.
export const NO_AGENT_BAR = new Set<CreatableFieldType>([
  'checkbox', 'date', 'singleCollaborator', 'multipleAttachments', 'phoneNumber', 'url', 'email', 'createdTime',
]);

// Lesson 44: the field's type as a row of the list (undefined for a type the list doesn't create, e.g. AI text)
export type Chosen = Kind & { type: CreatableFieldType };

export function kindOf(field: FieldSummary): Chosen | undefined {
  const kind = KINDS.find((k) => k.type === field.type);
  return kind?.type ? { ...kind, type: kind.type } : undefined;
}

// The Default box's text for a field being edited: its saved default (text, or a number as typed)
export function defaultTextOf(field: FieldSummary): string {
  if (field.type === 'singleLineText' || field.type === 'number') return String(field.options.defaultValue ?? '');
  return '';
}
