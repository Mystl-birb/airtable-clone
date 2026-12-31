'use client';

import { fieldOptionsSchemas, type DATE_FORMATS, type TIME_FORMATS } from '@airtable/contract';
import { formatDay, formatTime, timeZones, zoneName } from '@/lib/format/dates';
import { AppIcon } from '@/components/ui/AppIcon';
import { Toggle } from './FieldOptions';
import { OptionSelect } from '@/components/ui/OptionSelect';

const FORMAT_NAMES: Record<(typeof DATE_FORMATS)[number], string> = {
  local: 'Local',
  friendly: 'Friendly',
  us: 'US',
  european: 'European',
  iso: 'ISO',
};
const TIME_NAMES: Record<(typeof TIME_FORMATS)[number], string> = { '12hour': '12 hour', '24hour': '24 hour' };

// Lesson 43: the settings of a date field in the "Create field" form (measured, scratchpad base22/):
// - Date format: a dropdown whose rows show today in each format, "Local (12/29/2026)" … "ISO (2026-12-29)";
// - Include time: on adds Time format ("12 hour (8:36am)", now in each format) and "Use the same time zone for all
//   collaborators" under it;
// - Display time zone (always there); every switch starts off;
// - Default option: "Default to" + a blue "Current date" token: on = new records start on today's date.
// The switches and the dropdowns are lesson 41's Toggle and OptionSelect.
// Lesson 44b: also the Created time field's settings (measured, scratchpad base24/ w496): the same rows without
// "Default option", plus a "Time zone" dropdown ("GMT/UTC", then every zone) under "Use the same time zone for all
// collaborators" while that is on.
export function DateFieldOptions({
  options,
  onChange,
  createdTime,
}: {
  options: Record<string, unknown>;
  onChange: (patch: Record<string, unknown>) => void;
  createdTime?: boolean;
}) {
  // what's not set yet → its default (a created time field has no defaultToday, and a time zone)
  const date = createdTime
    ? { ...fieldOptionsSchemas.createdTime.parse(options), defaultToday: false }
    : { ...fieldOptionsSchemas.date.parse(options), timeZone: 'UTC' };
  const zonePicker = createdTime && date.includeTime && date.sameTimeZone;
  const now = new Date();
  return (
    <div className="field-options field-options--date">
      <OptionSelect
        label="Date format"
        value={date.dateFormat}
        options={Object.entries(FORMAT_NAMES).map(([value, name]) => ({
          value: value as keyof typeof FORMAT_NAMES,
          label: `${name} (${formatDay(now, value as keyof typeof FORMAT_NAMES)})`,
        }))}
        onChange={(dateFormat) => onChange({ dateFormat })}
      />
      <div className={date.includeTime ? 'date-options__row date-options__row--open' : 'date-options__row'}>
        <Toggle checked={date.includeTime} onChange={(includeTime) => onChange({ includeTime })}>
          Include time
        </Toggle>
      </div>
      {date.includeTime && (
        <>
          <div className="date-options__time">
            <OptionSelect
              label="Time format"
              value={date.timeFormat}
              options={Object.entries(TIME_NAMES).map(([value, name]) => ({
                value: value as keyof typeof TIME_NAMES,
                label: `${name} (${formatTime(now, value as keyof typeof TIME_NAMES)})`,
              }))}
              onChange={(timeFormat) => onChange({ timeFormat })}
            />
          </div>
          <div className={zonePicker ? 'date-options__row date-options__row--open' : 'date-options__row'}>
            <Toggle checked={date.sameTimeZone} onChange={(sameTimeZone) => onChange({ sameTimeZone })}>
              Use the same time zone for all collaborators
            </Toggle>
          </div>
          {zonePicker && (
            <div className="date-options__time">
              <OptionSelect
                label="Time zone"
                value={date.timeZone}
                options={timeZones().map((zone) => ({ value: zone, label: zoneName(zone) }))}
                onChange={(timeZone) => onChange({ timeZone })}
              />
            </div>
          )}
        </>
      )}
      <div className="date-options__row">
        <Toggle checked={date.showTimeZone} onChange={(showTimeZone) => onChange({ showTimeZone })}>
          Display time zone
        </Toggle>
      </div>
      {!createdTime && (
      <div className="date-options__default">
        <p className="date-options__small">Default option</p>
        <div className="date-options__row date-options__row--token">
          <Toggle checked={date.defaultToday} onChange={(defaultToday) => onChange({ defaultToday })}>
            Default to
            <span className="date-options__token">
              <span className="date-options__token-icon">
                <AppIcon name="CalendarBlank" size={16} />
              </span>
              <span className="date-options__token-text">Current date</span>
            </span>
          </Toggle>
        </div>
      </div>
      )}
    </div>
  );
}
