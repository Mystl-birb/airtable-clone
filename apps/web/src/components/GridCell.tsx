import { formatNumber, type FieldSummary } from '@airtable/contract';
import { AppIcon } from './AppIcon';

// What one cell shows, by field type (editing it is CellEditor.tsx, lesson 35). The API already checked each value
// with cleanCells, so a value here is either missing or the right type for its field.
// Measured on airtable.com (lesson 32): text 13px/19.5px cut with "…"; a single select = a round pill; an empty AI
// field = grey "Source fields are empty or unavailable" + an ⓘ. NOT measured yet (ours until their lessons):
// number (right-aligned), checkbox (a ✓; the empty box of a selected one is from pixels, lesson 35), date (as
// stored), the pill colours (lesson 42), users and attachments (they show nothing until people and files exist).
export function GridCell({ field, value }: { field: FieldSummary; value: unknown }) {
  switch (field.type) {
    case 'singleLineText':
    case 'multilineText':
    case 'phoneNumber': // shown as plain text until their own lessons (ours)
    case 'url':
    case 'email':
      return typeof value === 'string' ? <div className="grid-cell__text">{value}</div> : null;
    case 'aiText':
      if (typeof value === 'string') return <div className="grid-cell__text">{value}</div>;
      return (
        <div className="grid-cell__ai">
          <span className="grid-cell__ai-text">Source fields are empty or unavailable</span>
          <button type="button" className="grid-cell__ai-info" aria-label="Why is this empty?">
            <AppIcon name="Info" size={12} />
          </button>
        </div>
      );
    case 'singleSelect': {
      const choice = field.options.choices.find((c) => c.id === value);
      return choice ? (
        <div className="grid-cell__select">
          <span className="choice-pill" title={choice.name}>
            {choice.name}
          </span>
        </div>
      ) : null;
    }
    case 'number':
    // Lesson 41: shown with the field's formatting (1234567 → "1,234,567.00"); the cell keeps the plain number
    return typeof value === 'number' ? (
      <div className="grid-cell__text grid-cell__number">{formatNumber(value, field.options)}</div>
    ) : null;
    case 'checkbox':
      // Unchecked: an empty box that the CSS shows only in the selected cell (.is-cursor), as on airtable.com
      return (
        <div className="grid-cell__check">
          {value === true ? <AppIcon name="CheckBold" size={16} /> : <span className="grid-cell__box" />}
        </div>
      );
    case 'date':
      return typeof value === 'string' ? <div className="grid-cell__text">{value}</div> : null;
    case 'singleCollaborator':
    case 'multipleAttachments':
      return null;
  }
}