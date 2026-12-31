import type { FieldType } from '@airtable/contract';
import type { IconName } from '@/components/ui/AppIcon';

// The icon airtable.com draws before a field's name (lesson 31: the toolbar's field lists; lesson 32: the column
// headers). Names = Airtable's own sprite symbols. Record<FieldType, ...> makes TypeScript complain when a new
// field type is added without an icon. number / checkbox / date get their own icons with lessons 41-43; until
// then they borrow the text icon.
export const FIELD_ICON: Record<FieldType, IconName> = {
  singleLineText: 'TextAlt',
  multilineText: 'Paragraph',
  singleCollaborator: 'User',
  singleSelect: 'CaretCircleDown',
  multipleAttachments: 'File',
  aiText: 'ParagraphAi',
  number: 'HashStraight',
  checkbox: 'CheckSquare',
  date: 'CalendarBlank',
  phoneNumber: 'Phone', // phone number / URL / email: lesson 33c-3's type menu
  url: 'Link',
  email: 'EnvelopeSimple',
  createdTime: 'CalendarBlankLightning', // lesson 44b: the Add-field list's icon for it
  multipleSelects: 'Multiselect', // lesson 44b (measured: the Tags header in base24/)
};

// Lesson 45: a type's name and its place in the Hide fields "Filter by field type" menu (measured, scratchpad
// base25/ w078: the types the table has, in the Add-field list's order, the AI field last as "Long text" with its
// own icon). Record<FieldType, ...> again: a new type can't be forgotten.
export const FIELD_TYPE_NAME: Record<FieldType, { label: string; order: number }> = {
  singleLineText: { label: 'Single line text', order: 0 },
  multilineText: { label: 'Long text', order: 1 },
  multipleAttachments: { label: 'Attachment', order: 2 },
  checkbox: { label: 'Checkbox', order: 3 },
  multipleSelects: { label: 'Multiple select', order: 4 },
  singleSelect: { label: 'Single select', order: 5 },
  singleCollaborator: { label: 'User', order: 6 },
  date: { label: 'Date', order: 7 },
  phoneNumber: { label: 'Phone number', order: 8 },
  email: { label: 'Email', order: 9 },
  url: { label: 'URL', order: 10 },
  number: { label: 'Number', order: 11 },
  createdTime: { label: 'Created time', order: 12 },
  aiText: { label: 'Long text', order: 99 },
};
