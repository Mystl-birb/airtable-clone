'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FieldSummary } from '@airtable/contract';
import {
  HALF_HOURS,
  MONTHS,
  cellDate,
  dayPlaceholder,
  formatDay,
  formatTime,
  minutesOf,
  parseDay,
  parseTime,
  timePlaceholder,
  toCellValue,
  zoneLabel,
} from '@/lib/format/dates';
import { AppIcon } from '@/components/ui/AppIcon';
import type { EditorExit } from './CellEditor';

type DateField = Extract<FieldSummary, { type: 'date' }>;

// minutes after midnight → a Date today at that time (only for formatTime)
const atMinutes = (minutes: number) => new Date(2026, 0, 1, Math.floor(minutes / 60), minutes % 60);

// Lesson 43: a date cell being edited (measured, scratchpad base22/):
// - the cell turns into a white box: the date (67.9 wide), the time (72.5, only if the field includes time) and the
//   time zone ("+07", if the field shows it);
// - it opens with the date's text selected (one Backspace emptied it) and the calendar under the cell, its right
//   edge 8px left of the date box's right edge;
// - the calendar: the month, ‹ › to change it, Today, the days (today ringed, the chosen day blue). Typing a date
//   moves the calendar to it ("3/2" showed March). Picking a day (or Today) saves and closes; a day picked in an
//   empty cell with time gets the time of now (measured 8:36am), Today keeps the cell's time;
// - in the time box, a list of the 48 half hours hangs under it instead, scrolled to the current half hour;
// - Enter saves and selects the cell below (measured), like the other editors.
// Ours: Tab / Esc / a click elsewhere save what was typed, as CellEditor does; picking a time saves and closes;
// text that isn't a date keeps the old value. Drawn like SelectCellEditor: the calendar and the list go to .app
// (a portal), because the selected cell's transform would cut off position: fixed.
export function DateCellEditor({
  field,
  value,
  startText,
  onSave,
  onClose,
}: {
  field: DateField;
  value: unknown;
  startText: string | null; // null = opened by a click / Enter (the cell's date); text = opened by typing it
  onSave: (value: string | null) => void;
  onClose: (exit: EditorExit) => void;
}) {
  const { dateFormat, timeFormat, includeTime, showTimeZone } = field.options;
  const current = cellDate(value);
  const ref = useRef<HTMLDivElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const [dayText, setDayText] = useState(startText ?? (current ? formatDay(current, dateFormat) : ''));
  const [timeText, setTimeText] = useState(current && includeTime ? formatTime(current, timeFormat) : '');
  const [focus, setFocus] = useState<'day' | 'time'>('day');
  const [box, setBox] = useState<{ cellBottom: number; dayRight: number; timeLeft: number } | null>(null);

  // Measured before the first paint: where the calendar / the time list hang
  useLayoutEffect(() => {
    const cell = ref.current?.closest('[role="gridcell"]')?.getBoundingClientRect();
    const day = dayRef.current?.getBoundingClientRect();
    if (!cell || !day) return;
    // +1: airtable.com's selected cell is 1px taller than ours, so its bottom (where they hang) is 1px lower
    setBox({ cellBottom: cell.bottom + 1, dayRight: day.right, timeLeft: day.right });
  }, []);

  useEffect(() => {
    const el = dayRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (startText === null) el.select(); // opened on its date: all of it selected (measured)
    else el.setSelectionRange(el.value.length, el.value.length); // opened by typing: the caret after it
  }, [startText]);

  // What the boxes say now, as a cell value. undefined = not a date: the old value stays.
  function typedValue(): string | null | undefined {
    if (!dayText.trim()) return null;
    const day = parseDay(dayText, dateFormat);
    if (!day) return undefined;
    if (!includeTime) return toCellValue(day, null, false);
    const minutes = timeText.trim() ? parseTime(timeText) : current ? minutesOf(current) : minutesOf(new Date());
    return minutes === null ? undefined : toCellValue(day, minutes, true);
  }

  function finish(next: string | null | undefined, keepFocus: boolean, exit?: EditorExit) {
    if (done.current) return;
    done.current = true;
    if (next !== undefined && next !== (value ?? null)) onSave(next);
    if (keepFocus) ref.current?.closest<HTMLElement>('[role="gridcell"]')?.focus({ preventScroll: true });
    onClose(exit);
  }

  // The time box's minutes: the typed time, else the cell's, else now
  const timeMinutes = parseTime(timeText) ?? (current ? minutesOf(current) : minutesOf(new Date()));

  // A day of the calendar: saved at once. The time stays; an empty cell gets the time of now (measured).
  function pickDay(day: Date) {
    finish(toCellValue(day, includeTime ? timeMinutes : null, includeTime), true);
  }
  function pickTime(minutes: number) {
    const day = parseDay(dayText, dateFormat) ?? current ?? new Date(); // no date yet: today (ours)
    finish(toCellValue(day, minutes, true), true);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.currentTarget === timeRef.current && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      // ↑ / ↓ in the time box: the half hour before / after (ours; the list's hidden status mentions the arrows)
      e.preventDefault();
      const near = Math.floor(timeMinutes / 30) * 30;
      const next = e.key === 'ArrowDown' ? (near + 30) % 1440 : timeMinutes > near ? near : (near + 1410) % 1440;
      setTimeText(formatTime(atMinutes(next), timeFormat));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      finish(typedValue(), true, 'down');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(typedValue(), true);
    } else if (e.key === 'Tab') {
      // From the date to the time box (the browser's own Tab) when there is one; otherwise out of the editor
      const toTime = e.currentTarget === dayRef.current && includeTime && !e.shiftKey;
      const toDay = e.currentTarget === timeRef.current && e.shiftKey;
      if (toTime || toDay) return;
      e.preventDefault();
      finish(typedValue(), true, e.shiftKey ? 'left' : 'right');
    }
  }

  // The calendar follows the typed date while it is a date (measured "3/2" → March); otherwise the cell's, or today
  const shown = parseDay(dayText, dateFormat) ?? current ?? new Date();

  return (
    <div
      ref={ref}
      className="date-editor"
      onBlur={(e) => {
        // focus moving between the boxes / into the calendar isn't a blur of the editor; Alt+Tab isn't a click away
        const to = e.relatedTarget as Node | null;
        if (!ref.current?.contains(to) && !popRef.current?.contains(to) && document.hasFocus()) {
          finish(typedValue(), false);
        }
      }}
    >
      {/* 67.9 wide (measured with a time after it); a long Friendly date without time gets the whole box (ours) */}
      <div className={includeTime || dateFormat !== 'friendly' ? 'date-editor__day is-fixed' : 'date-editor__day'}>
        <input
          ref={dayRef}
          className="date-editor__input"
          role="combobox"
          aria-expanded={focus === 'day'}
          aria-haspopup="dialog"
          aria-label={field.name}
          placeholder={dayPlaceholder(dateFormat)}
          value={dayText}
          spellCheck={false}
          onChange={(e) => setDayText(e.target.value)}
          onFocus={() => setFocus('day')}
          onKeyDown={onKeyDown}
        />
        <span className="visually-hidden">Date format: {dayPlaceholder(dateFormat)}</span>
      </div>
      {includeTime && (
        <div className="date-editor__time">
          <span className="visually-hidden">Time format: {timePlaceholder(timeFormat)}</span>
          <input
            ref={timeRef}
            className="date-editor__input date-editor__input--time"
            aria-label="Time"
            placeholder={timePlaceholder(timeFormat)}
            value={timeText}
            spellCheck={false}
            onChange={(e) => setTimeText(e.target.value)}
            onFocus={() => setFocus('time')}
            onKeyDown={onKeyDown}
          />
        </div>
      )}
      {includeTime && showTimeZone && <div className="date-editor__zone">{zoneLabel(current ?? new Date())}</div>}
      {box &&
        createPortal(
          <div ref={popRef}>
            {focus === 'day' ? (
              <Calendar
                key={`${shown.getFullYear()}-${shown.getMonth()}`}
                shown={shown}
                chosen={parseDay(dayText, dateFormat)}
                right={box.dayRight - 8}
                top={box.cellBottom}
                onPick={pickDay}
                onToday={() => pickDay(new Date())}
              />
            ) : (
              <TimeList
                minutes={timeMinutes}
                timeFormat={timeFormat}
                left={box.timeLeft - 4}
                top={box.cellBottom}
                onPick={pickTime}
              />
            )}
          </div>,
          document.querySelector('.app') ?? document.body,
        )}
    </div>
  );
}

// The calendar (measured): 285 wide, a white box with the big shadow, 12/32 padding; the month's name; Su-Sa; the
// days in weeks from Sunday, the days of other months left blank. ‹ and › are full-height strips at the sides.
// Every press inside keeps the focus in the date box (preventDefault on mousedown), so the editor doesn't blur.
function Calendar({
  shown,
  chosen,
  right,
  top,
  onPick,
  onToday,
}: {
  shown: Date;
  chosen: Date | null;
  right: number;
  top: number;
  onPick: (day: Date) => void;
  onToday: () => void;
}) {
  const [month, setMonth] = useState({ year: shown.getFullYear(), month: shown.getMonth() });
  const first = new Date(month.year, month.month, 1);
  const days = new Date(month.year, month.month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: first.getDay() }, () => null), // blanks before the 1st (getDay: 0 = Sunday)
    ...Array.from({ length: days }, (_, i) => new Date(month.year, month.month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const today = new Date().toDateString();
  const step = (by: number) => {
    const d = new Date(month.year, month.month + by, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  };
  const keep = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div
      className="date-picker"
      role="dialog"
      aria-label="Choose a date"
      style={{ top, left: Math.max(8, right - 285) }}
      onMouseDown={keep}
    >
      <span
        role="button"
        tabIndex={-1}
        className="date-picker__nav"
        aria-label="Previous Month"
        onClick={() => step(-1)}
      >
        <AppIcon name="ChevronRight" size={12} className="date-picker__prev-icon" />
      </span>
      <span
        role="button"
        tabIndex={-1}
        className="date-picker__nav date-picker__nav--next"
        aria-label="Next Month"
        onClick={() => step(1)}
      >
        <AppIcon name="ChevronRight" size={12} />
      </span>
      <div className="date-picker__caption" role="heading" aria-level={2}>
        {MONTHS[month.month]} {month.year}
      </div>
      <div className="date-picker__grid" role="grid">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <div key={d} className="date-picker__weekday" role="columnheader">
            {d}
          </div>
        ))}
        {cells.map((day, i) =>
          day ? (
            <div
              key={i}
              role="gridcell"
              aria-label={day.toDateString()} // "Tue Dec 29 2026", as on airtable.com
              aria-selected={chosen?.toDateString() === day.toDateString()}
              className={[
                'date-picker__day',
                day.toDateString() === today && 'is-today',
                chosen?.toDateString() === day.toDateString() && 'is-chosen',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onPick(day)}
            >
              {day.getDate()}
            </div>
          ) : (
            <div key={i} className="date-picker__day date-picker__day--outside" />
          ),
        )}
      </div>
      <button type="button" tabIndex={-1} className="date-picker__today" onClick={onToday}>
        Today
      </button>
    </div>
  );
}

// The time list (measured): 81 × 220, its left 4px left of the time box, 12:00am … 11:30pm, 34 high each, the
// current half hour shaded and scrolled into view at the bottom of the list.
function TimeList({
  minutes,
  timeFormat,
  left,
  top,
  onPick,
}: {
  minutes: number;
  timeFormat: DateField['options']['timeFormat'];
  left: number;
  top: number;
  onPick: (minutes: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const near = Math.floor(minutes / 30) * 30; // 8:36 → the 8:30 row (measured)
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('.is-near');
    if (list && row) list.scrollTop = Math.max(0, row.offsetTop + row.offsetHeight - list.clientHeight);
  }, [near]);
  return (
    <>
      <ul
        ref={listRef}
        className="time-list"
        role="listbox"
        aria-label="Time"
        style={{ top, left }}
        onMouseDown={(e) => e.preventDefault()}
      >
        {HALF_HOURS.map((m) => (
          <li
            key={m}
            role="option"
            aria-selected={m === near}
            className={m === near ? 'time-list__row is-near' : 'time-list__row'}
            onClick={() => onPick(m)}
          >
            {formatTime(atMinutes(m), timeFormat)}
          </li>
        ))}
      </ul>
      <span className="visually-hidden" role="status">
        48 results are available, use up and down arrow keys to navigate. Press Enter key to select.
      </span>
    </>
  );
}
