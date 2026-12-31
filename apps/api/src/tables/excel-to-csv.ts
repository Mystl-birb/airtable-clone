import { createWriteStream } from 'node:fs';
import { once } from 'node:events';
import { finished } from 'node:stream/promises';
import { Open, type File } from 'unzipper';
import { SaxesParser } from 'saxes';
import { IMPORT_MAX_COLUMNS, IMPORT_MAX_ROWS } from '@airtable/contract';
import { ImportError } from './csv-import';

// "+ Add or import" → Microsoft Excel (ours: airtable.com's Excel import was not captured). The uploaded .xlsx file
// is turned into a CSV file, and from there it IS a CSV import (csv-import.ts): the same analysis, type guesses,
// preview and table. Only the FIRST sheet is imported (ours).
// Parts: excelToCsv (the whole job) · readXml (one part of the zip, streamed through a SAX parser) · workbook /
// sharedStrings / dateStyles (what the sheet's cells point to) · cellText + serialDate (one cell → CSV text).
//
// What an .xlsx file is: a zip of XML files. xl/workbook.xml lists the sheets, xl/_rels/workbook.xml.rels says
// which file each sheet is in (xl/worksheets/sheet1.xml), xl/sharedStrings.xml holds every text once (a text cell
// stores only its number in that list), xl/styles.xml says which cells are dates (a date is a number of days with
// a date format). Two tools do the hard parts:
// - unzipper's Open.file reads the zip's table of contents (at the END of the file) and opens any part directly,
//   so the order a program wrote the parts in doesn't matter (exceljs's stream reader broke on that).
// - saxes is a SAX parser: it reads XML as a stream of "tag opened / text / tag closed" events (Python: xml.sax),
//   so a 100k-row sheet is never in memory as a whole; one row at a time goes to the CSV file.

const MAX_PART = 500_000_000; // the most unzipped characters read from one part (ours): a "zip bomb" stops here
const UNREADABLE = "This file couldn't be read as an Excel workbook (.xlsx).";
// Excel's built-in number formats that show a date or time (ids 14-22, plus the Asian-locale ones)
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45,
  46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

export async function excelToCsv(xlsxPath: string, csvPath: string) {
  const out = createWriteStream(csvPath);
  out.on('error', () => {}); // a write error is reported by once() / finished() below, not as a crash
  try {
    const zip = await Open.file(xlsxPath);
    // part name → part; some programs write "/xl/..." with a leading slash
    const parts = new Map(zip.files.map((file) => [file.path.replace(/^\/+/, ''), file]));
    const { sheetPath, date1904 } = await workbook(parts);
    const strings = await sharedStrings(parts.get('xl/sharedStrings.xml'));
    const isDate = await dateStyles(parts.get('xl/styles.xml'));
    const sheet = parts.get(sheetPath);
    if (!sheet) throw new ImportError(400, UNREADABLE);

    // The sheet, row by row. A cell: <c r="B2" t="s" s="3"><v>12</v></c> (r = its place, t = its type,
    // s = its style, v = its value); an inline text: <c t="inlineStr"><is><t>Hi</t></is></c>.
    let row: string[] = [];
    let cell: { col: number; type: string; style: number } | null = null;
    let value = '';
    let inValue = false;
    let phonetic = 0; // inside <rPh>: Japanese reading hints, not part of the text
    let nextCol = 0;
    let lines = 0;
    let pending: string[] = []; // finished CSV lines, written after each chunk (see readXml)
    await readXml(sheet, {
      open(name, attrs) {
        if (name === 'row') {
          row = [];
          nextCol = 0;
        } else if (name === 'c') {
          const at = attrs.r ? columnIndex(attrs.r) : -1;
          cell = { col: at >= 0 ? at : nextCol, type: attrs.t ?? 'n', style: Number(attrs.s ?? 0) };
          value = '';
        } else if (cell && (name === 'v' || name === 't')) inValue = true;
        else if (name === 'rPh') phonetic++;
      },
      text(text) {
        if (inValue && !phonetic) value += text;
      },
      close(name) {
        if (name === 'v' || name === 't') inValue = false;
        else if (name === 'rPh') phonetic--;
        else if (name === 'c' && cell) {
          if (cell.col >= IMPORT_MAX_COLUMNS) {
            throw new ImportError(400, `This file has more than ${IMPORT_MAX_COLUMNS} columns.`);
          }
          row[cell.col] = cellText(cell.type, value, strings, isDate[cell.style] ?? false, date1904);
          nextCol = cell.col + 1;
          cell = null;
        } else if (name === 'row') {
          if (++lines > IMPORT_MAX_ROWS + 1) {
            throw new ImportError(400, `This file has more than ${IMPORT_MAX_ROWS.toLocaleString('en-US')} rows.`);
          }
          // Array.from fills the holes left by empty cells (a row with no cells = an empty line, which the CSV
          // reader skips)
          pending.push(Array.from(row, (text) => csvQuote(text ?? '')).join(',') + '\r\n');
        }
      },
      // Backpressure: write() returns false when the disk can't keep up; then wait for 'drain'
      async flush() {
        for (const line of pending) if (!out.write(line)) await once(out, 'drain');
        pending = [];
      },
    });
    out.end();
    await finished(out);
  } catch (error) {
    out.destroy();
    if (error instanceof ImportError) throw error;
    throw new ImportError(400, UNREADABLE); // not a zip, broken XML, a part missing...
  }
}

type XmlHandlers = {
  open?: (name: string, attrs: Record<string, string>) => void;
  text?: (text: string) => void;
  close?: (name: string) => void;
  flush?: () => Promise<void>; // after each chunk of the file: write out what the handlers produced
};

// Streams one part of the zip through the SAX parser. Tag names lose their prefix ("x:row" → "row": some programs
// write prefixed tags). setEncoding('utf8') = a letter split between two chunks is put back together first.
async function readXml(file: File | undefined, on: XmlHandlers) {
  if (!file) return;
  const parser = new SaxesParser();
  parser.on('opentag', (tag) => on.open?.(localName(tag.name), tag.attributes as Record<string, string>));
  parser.on('text', (text) => on.text?.(text));
  parser.on('cdata', (text) => on.text?.(text));
  parser.on('closetag', (tag) => on.close?.(localName(tag.name)));
  const stream = file.stream();
  stream.setEncoding('utf8');
  let read = 0;
  for await (const chunk of stream as AsyncIterable<string>) {
    read += chunk.length;
    if (read > MAX_PART) throw new ImportError(400, 'This workbook is too big to import.');
    parser.write(chunk);
    await on.flush?.();
  }
  parser.close();
  await on.flush?.();
}

const localName = (name: string) => name.slice(name.indexOf(':') + 1);
// An attribute by its name without prefix ("r:id" → id)
const attr = (attrs: Record<string, string>, name: string) =>
  Object.entries(attrs).find(([key]) => localName(key) === name)?.[1];

// The first sheet's part name and the date system (date1904: old Mac files count days from 1904, not 1900)
async function workbook(parts: Map<string, File>) {
  let firstId: string | undefined;
  let date1904 = false;
  await readXml(parts.get('xl/workbook.xml'), {
    open(name, attrs) {
      if (name === 'workbookPr') date1904 = attrs.date1904 === '1' || attrs.date1904 === 'true';
      if (name === 'sheet' && firstId === undefined) firstId = attr(attrs, 'id');
    },
  });
  let target: string | undefined;
  await readXml(parts.get('xl/_rels/workbook.xml.rels'), {
    open(name, attrs) {
      if (name === 'Relationship' && attrs.Id === firstId) target = attrs.Target;
    },
  });
  // Target is relative to xl/ ("worksheets/sheet1.xml") or absolute ("/xl/worksheets/sheet1.xml")
  if (target) return { sheetPath: target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`, date1904 };
  // No workbook list: the lowest-numbered sheet file
  const sheets = [...parts.keys()].filter((path) => /^xl\/worksheets\/sheet\d+\.xml$/.test(path));
  sheets.sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  return { sheetPath: sheets[0] ?? '', date1904 };
}

// xl/sharedStrings.xml: <si><t>Hello</t></si>, or styled runs <si><r><t>He</t></r><r><t>llo</t></r></si>
async function sharedStrings(file: File | undefined) {
  const strings: string[] = [];
  let current = '';
  let inText = false;
  let phonetic = 0;
  await readXml(file, {
    open(name) {
      if (name === 'si') current = '';
      else if (name === 't') inText = true;
      else if (name === 'rPh') phonetic++;
    },
    text(text) {
      if (inText && !phonetic) current += text;
    },
    close(name) {
      if (name === 't') inText = false;
      else if (name === 'rPh') phonetic--;
      else if (name === 'si') strings.push(current);
    },
  });
  return strings;
}

// xl/styles.xml → for each style number (a cell's s="3"), whether it shows a date. <numFmts> has the file's own
// formats (<numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>); <cellXfs> is the list of styles, each with a numFmtId.
async function dateStyles(file: File | undefined) {
  const formats = new Map<number, string>();
  const styles: number[] = [];
  let inCellXfs = false;
  await readXml(file, {
    open(name, attrs) {
      if (name === 'numFmt') formats.set(Number(attrs.numFmtId), attrs.formatCode ?? '');
      else if (name === 'cellXfs') inCellXfs = true;
      else if (name === 'xf' && inCellXfs) styles.push(Number(attrs.numFmtId ?? 0));
    },
    close(name) {
      if (name === 'cellXfs') inCellXfs = false;
    },
  });
  return styles.map((id) => {
    const code = formats.get(id);
    if (code === undefined) return BUILTIN_DATE_FORMATS.has(id);
    // A format with d / m / y / h / s outside "quoted text", \escaped letters and [brackets] (colours, [h] elapsed
    // hours, which is a duration, not a date) is a date or time format
    return /[dmyhs]/i.test(code.replace(/"[^"]*"/g, '').replace(/\\./g, '').replace(/\[[^\]]*\]/g, ''));
  });
}

// One cell → the text the CSV analysis expects: numbers "12.5", booleans true / false, dates "2026-12-31"
function cellText(type: string, raw: string, strings: string[], isDate: boolean, date1904: boolean): string {
  switch (type) {
    case 's': // a shared text: raw is its number in the list
      return strings[Number(raw)] ?? '';
    case 'b':
      return raw === '' ? '' : raw === '1' ? 'true' : 'false';
    case 'str': // a formula's text result
    case 'inlineStr':
    case 'e': // an error: #DIV/0!, #N/A...
      return raw;
    case 'd': // an ISO date (rare)
      return raw.endsWith('T00:00:00') || raw.endsWith('T00:00:00Z') ? raw.slice(0, 10) : raw.replace('T', ' ').slice(0, 19);
    default: {
      // a number ('n'); Number() also turns 1.2E-3 into 0.0012 so the number guess can match it
      if (raw.trim() === '') return '';
      const number = Number(raw);
      if (!Number.isFinite(number)) return raw;
      return isDate ? serialDate(number, date1904) : String(number);
    }
  }
}

// Excel stores a date as days since 1899-12-30 (1904-01-01 in the 1904 system), the time as the fraction. No time
// zone: the result is what the sheet shows. 2026-12-31 or "2026-12-31 14:30:00".
function serialDate(days: number, date1904: boolean) {
  const start = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const date = new Date(start + Math.round(days * 86_400_000));
  if (Number.isNaN(date.getTime())) return String(days);
  const iso = date.toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.slice(0, 19).replace('T', ' ');
}

// "AB12" → 27 (A = 0): the letters are a base-26 number
function columnIndex(ref: string) {
  let n = 0;
  for (const ch of ref.toUpperCase()) {
    if (ch < 'A' || ch > 'Z') break;
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  return n - 1;
}

// CSV quoting: a value with a comma, quote or line break goes in "quotes", and a quote inside is written twice
function csvQuote(text: string) {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
