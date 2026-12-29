import { isIsoDate, type DATE_FORMATS, type FieldSummary, type TIME_FORMATS } from '@airtable/contract';

// Lesson 43: dates as the date field shows them, and the text typed into its editor read back as a date.
// A cell holds "2026-12-29" (a day, no time) or "2026-12-29T01:36:00.000Z" (a moment, stored in UTC). Both are shown
// in the viewer's own time zone, as airtable.com does with "Use the same time zone for all collaborators" off.
// Python comparison: datetime.strptime / strftime, with the formats written out by hand.

export type DateOptions = Extract<FieldSummary, { type: 'date' }>['options'];
type DateFormat = (typeof DATE_FORMATS)[number];
type TimeFormat = (typeof TIME_FORMATS)[number];

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const pad = (n: number) => String(n).padStart(2, '0');

// A local Date → "2026-12-29" (toISOString would give the UTC day, a day off east or west of London)
export function isoDay(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export const todayIso = () => isoDay(new Date());

// A cell value → a local Date: a day is midnight of that day here, a moment is that moment here. null = not a date.
export function cellDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  if (isIsoDate(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Which order the browser writes a date in for "Local": en-US gives month/day/year (measured "12/29/2026")
function localOrder(): ('day' | 'month' | 'year')[] {
  const parts = new Intl.DateTimeFormat().formatToParts(new Date(2026, 11, 29));
  return parts.map((p) => p.type).filter((t): t is 'day' | 'month' | 'year' => ['day', 'month', 'year'].includes(t));
}

// The day as each format writes it (measured: "Local (12/29/2026)", "Friendly (December 29, 2026)", "US
// (12/29/2026)", "European (29/12/2026)", "ISO (2026-12-29)"; a cell showed "12/2/2026", so no leading zeros)
export function formatDay(date: Date, format: DateFormat): string {
  const [y, m, d] = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  switch (format) {
    case 'local':
      return date.toLocaleDateString();
    case 'friendly':
      return `${MONTHS[m - 1]} ${d}, ${y}`;
    case 'us':
      return `${m}/${d}/${y}`;
    case 'european':
      return `${d}/${m}/${y}`;
    case 'iso':
      return isoDay(date);
  }
}

// The time: "8:36am" or "08:36" (measured: "12 hour (8:36am)", "24 hour (08:36)")
export function formatTime(date: Date, format: TimeFormat): string {
  const [h, min] = [date.getHours(), pad(date.getMinutes())];
  if (format === '24hour') return `${pad(h)}:${min}`;
  return `${h % 12 || 12}:${min}${h < 12 ? 'am' : 'pm'}`;
}

// The time zone after the time: "+07" (measured, Vietnam). Half-hour zones get their minutes too: "+0530" (ours).
export function zoneLabel(date: Date): string {
  const offset = -date.getTimezoneOffset(); // getTimezoneOffset is UTC minus local, in minutes: -420 for UTC+7
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return sign + pad(Math.floor(abs / 60)) + (abs % 60 ? pad(abs % 60) : '');
}

// Lesson 44b (created time with "Use the same time zone for all collaborators"): the wall clock of another zone as a
// local Date, so formatDay / formatTime (which read the local clock) show that zone's day and time. Intl tells the
// day and time of a moment in any IANA zone ("Asia/Ho_Chi_Minh"); a bad zone name falls back to the local clock.
// Python comparison: dt.astimezone(ZoneInfo(zone)).replace(tzinfo=None).
export function inZone(date: Date, timeZone: string): Date {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(date);
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return new Date(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  } catch {
    return date;
  }
}
// That zone's "+07" (its offset = its wall clock minus UTC's); "UTC" itself shows "+00" (ours)
export function zoneLabelIn(date: Date, timeZone: string): string {
  const wall = inZone(date, timeZone);
  const utc = inZone(date, 'UTC');
  const offset = Math.round((wall.getTime() - utc.getTime()) / 60_000);
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  return sign + pad(Math.floor(abs / 60)) + (abs % 60 ? pad(abs % 60) : '');
}
// Every zone the browser knows, for the Time zone dropdown ("GMT/UTC" first, measured as the shown value)
export function timeZones(): string[] {
  const all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone');
  return ['UTC', ...(all ?? []).filter((z) => z !== 'UTC')];
}
export const zoneName = (zone: string) => (zone === 'UTC' ? 'GMT/UTC' : zone.replace(/_/g, ' '));

// The editor's grey hints (measured for US-style dates: "Date format: mm/dd/yyyy", "Time format: hh:mm pm"; the
// friendly and 24 hour ones are ours)
export function dayPlaceholder(format: DateFormat): string {
  if (format === 'iso') return 'yyyy-mm-dd';
  if (format === 'friendly') return 'month d, yyyy';
  if (format === 'european') return 'dd/mm/yyyy';
  if (format === 'us') return 'mm/dd/yyyy';
  const names = { day: 'dd', month: 'mm', year: 'yyyy' };
  return localOrder().map((t) => names[t]).join('/');
}
export const timePlaceholder = (format: TimeFormat) => (format === '24hour' ? 'hh:mm' : 'hh:mm pm');

// A day built from typed numbers, if it is a real one (2/30 isn't). A missing year = this year, "26" = 2026 (ours).
function makeDay(year: number | undefined, month: number, day: number): Date | null {
  const y = year === undefined ? new Date().getFullYear() : year < 100 ? 2000 + year : year;
  const date = new Date(y, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

// Typed text → a day, read in the field's format: "3/2" is March 2 in US / Local (en-US), 3 February in European.
// Friendly also takes a month name: "dec 29", "December 29, 2026". null = not a date (yet).
export function parseDay(text: string, format: DateFormat): Date | null {
  const t = text.trim();
  if (!t) return null;
  if (format === 'friendly') {
    const named = /^([a-z]+)\.?\s+(\d{1,2})(?:,?\s+(\d{2,4}))?$/i.exec(t);
    if (named) {
      const month = MONTHS.findIndex((name) => name.toLowerCase().startsWith(named[1].toLowerCase()));
      if (month >= 0 && named[1].length >= 3) {
        return makeDay(named[3] ? Number(named[3]) : undefined, month + 1, Number(named[2]));
      }
      return null;
    }
  }
  const nums = t.split(/[^\d]+/).filter(Boolean).map(Number);
  if (nums.length < 2 || nums.length > 3 || /[a-z]/i.test(t)) return null;
  const order =
    format === 'iso' ? (['year', 'month', 'day'] as const)
    : format === 'european' ? (['day', 'month', 'year'] as const)
    : format === 'local' ? localOrder()
    : (['month', 'day', 'year'] as const);
  // Two numbers = no year: they are the month and the day, in this format's order
  const named: Partial<Record<'day' | 'month' | 'year', number>> = {};
  const used = nums.length === 2 ? order.filter((o) => o !== 'year') : order;
  used.forEach((part, i) => (named[part] = nums[i]));
  return makeDay(named.year, named.month!, named.day!);
}

// Typed text → minutes after midnight: "8:36am", "8:36 PM", "8pm", "20:15", "0815" (ours). null = not a time.
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2}):?(\d{2})?\s*([ap])?\.?m?\.?$/i.exec(text.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else if (h > 23) return null;
  return h * 60 + min;
}

// A day + a time → what the cell stores: "2026-12-29" without time, the moment in UTC with it
export function toCellValue(day: Date, minutes: number | null, includeTime: boolean): string {
  if (!includeTime) return isoDay(day);
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  at.setMinutes(minutes ?? 0);
  return at.toISOString();
}

// The minutes of a moment, for a time input
export const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

// The time list's 48 rows: 12:00am, 12:30am … 11:30pm (measured), as minutes
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => i * 30);
