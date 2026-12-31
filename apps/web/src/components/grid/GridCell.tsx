import { createContext, useContext } from 'react';
import { formatNumber, type Attachment, type FieldSummary } from '@airtable/contract';
import { cellDate, formatDay, formatTime, inZone, zoneLabel, zoneLabelIn } from '@/lib/format/dates';
import { useCollaborators } from '@/lib/records/useRecords';
import { AppIcon } from '@/components/ui/AppIcon';
import { CheckboxIcon, ChoicePill } from '@/components/fields/Choices';
import { UserPill, cellUserIds } from '@/components/fields/Users';

// Lesson 49: the Find in view text ('' = none). Every cell's text marks it with <mark class="search-match">
// (measured: yellow rgb(255,214,107), r 2). A context, so the grid doesn't pass it to thousands of cells by hand.
export const FindTextContext = createContext('');

// `text` with every case-insensitive hit of the find text wrapped in a <mark>
export function Marked({ text }: { text: string }) {
  const find = useContext(FindTextContext).toLowerCase();
  if (!find) return <>{text}</>;
  const lower = text.toLowerCase();
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (let hit = lower.indexOf(find); hit !== -1; hit = lower.indexOf(find, at)) {
    parts.push(text.slice(at, hit), <mark key={hit} className="search-match">{text.slice(hit, hit + find.length)}</mark>);
    at = hit + find.length;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

// What one cell shows, by field type (editing it is CellEditor.tsx, lesson 35). The API already checked each value
// Lesson 43 (measured): a date in the field's format, then its time and "+07" when the field has them.
// Lesson 44b: users = pills (UserCell), attachments = small previews (AttachmentThumbs), created time = the record's
// createdAt (the column's accessor hands it in as the value) in the field's date format.
export function GridCell({ tableId, field, value }: { tableId: string; field: FieldSummary; value: unknown }) {
  switch (field.type) {
    case 'singleLineText':
    case 'multilineText':
    case 'phoneNumber': // shown as plain text until their own lessons (ours)
    case 'url':
    case 'email':
      return typeof value === 'string' ? <div className="grid-cell__text"><Marked text={value}/></div> : null;
    case 'aiText':
      if (typeof value === 'string') return <div className="grid-cell__text"><Marked text={value} /></div>;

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
          <ChoicePill choice={choice} />
        </div>
      ) : null;
    }
    case 'multipleSelects': {
      // lesson 44b: the options as pills side by side, in the order they were added (cut off at the cell's edge)
      const ids = Array.isArray(value) ? value : [];
      const picked = ids.map((id) => field.options.choices.find((c) => c.id === id)).filter((c) => c !== undefined);
      return picked.length ? (
        <div className="grid-cell__select grid-cell__multi">
          {picked.map((choice) => (
            <ChoicePill key={choice.id} choice={choice} />
          ))}
        </div>
      ) : null;
    }
    case 'number':
    // Lesson 41: shown with the field's formatting (1234567 → "1,234,567.00"); the cell keeps the plain number
    return typeof value === 'number' ? (
      <div className="grid-cell__text grid-cell__number"><Marked text={formatNumber(value, field.options)} /></div>
    ) : null;
    case 'checkbox':
      // Unchecked: an empty box that the CSS shows only in the selected cell (.is-cursor), as on airtable.com
      return (
        <div className="grid-cell__check">
          {value === true ? (
            <CheckboxIcon icon={field.options.icon} color={field.options.color} />
          ) : (
            <span className="grid-cell__box" />
          )}
        </div>
      );
    case 'date':
    case 'createdTime': {
      const moment = cellDate(value);
      if (!moment) return null;
      const { dateFormat, includeTime, timeFormat, showTimeZone } = field.options;
      // lesson 44b: "Use the same time zone for all collaborators" = the field's zone for everyone
      const zone = field.type === 'createdTime' && field.options.sameTimeZone ? field.options.timeZone : null;
      const date = zone ? inZone(moment, zone) : moment;
      return (
        <div className="grid-cell__date">
          <div className={includeTime ? 'grid-cell__day grid-cell__day--fixed' : 'grid-cell__day'}>
            {formatDay(date, dateFormat)}
          </div>
          {includeTime && <div className="grid-cell__time">{formatTime(date, timeFormat)}</div>}
          {includeTime && showTimeZone && (
            <div className="grid-cell__zone">{zone ? zoneLabelIn(moment, zone) : zoneLabel(moment)}</div>
          )}
        </div>
      );
    }
    case 'singleCollaborator':
      return <UserCell tableId={tableId} value={value} />;
    case 'multipleAttachments':
      return Array.isArray(value) && value.length ? <AttachmentThumbs files={value as Attachment[]} /> : null;
  }
}

// The users of a User cell as pills (lesson 44b, measured in the Default option list: 22 tall, avatar + name).
// The cell holds ids; the names come from the table's collaborators (one cached request for every cell).
function UserCell({ tableId, value }: { tableId: string; value: unknown }) {
  const people = useCollaborators(tableId).data ?? [];
  const users = cellUserIds(value).flatMap((id) => people.filter((p) => p.id === id));
  if (!users.length) return null;
  return (
    <div className="grid-cell__users">
      {users.map((user) => (
        <UserPill key={user.id} user={user} />
      ))}
    </div>
  );
}

// Lesson 44b: an Attachment cell's files, side by side: a picture shows itself, any other file a grey tile with a
// page icon (ours: the capture never had a file in a cell, so this look isn't airtable.com's measured one).
// ?type= tells the API which type it may serve inline (attachments.controller.ts).
export function AttachmentThumbs({ files }: { files: Attachment[] }) {
  return (
    <div className="grid-cell__files">
      {files.map((file) => (
        <a
          key={file.id}
          className="grid-cell__file"
          href={fileUrl(file)}
          target="_blank"
          rel="noreferrer"
          title={file.filename}
          onMouseDown={(e) => e.stopPropagation()} // a click opens the file, it doesn't start a cell drag
        >
          {file.type?.startsWith('image/') ? (
            // eslint-disable-next-line @next/next/no-img-element -- our own API's file, not a Next image
            <img className="grid-cell__file-img" src={fileUrl(file)} alt={file.filename} draggable={false} />
          ) : (
            <span className="grid-cell__file-doc">
              <AppIcon name="FileText" size={16} />
            </span>
          )}
        </a>
      ))}
    </div>
  );
}
const fileUrl = (file: Attachment) => (file.type ? `${file.url}?type=${encodeURIComponent(file.type)}` : file.url);
