import type { FieldType } from '@airtable/contract';
import type { IconName } from '@/components/AppIcon';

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