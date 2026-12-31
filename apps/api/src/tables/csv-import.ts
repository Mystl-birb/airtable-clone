import { createReadStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { parse } from 'csv-parse';
import { IMPORT_MAX_COLUMNS, IMPORT_MAX_ROWS, type ImportFieldType } from '@airtable/contract';

// Lesson 33c: everything about reading a CSV file, kept apart from the HTTP code (imports.controller.ts).
// Parts: csvRows (the file as rows) · ColumnGuess + toCell (types) · fieldNames · analyzeCsv · ImportStore (uploads
// waiting for Next). An Excel upload is turned into a CSV file first (excel-to-csv.ts) and then goes through all of it.

// One CSV column after the analysis, in both versions: header line on (the usual) and off (lesson 33c-3's
// "Use first row as headers" switch: the header line is then one more data row).
export type ImportColumn = {
  name: string;
  header: string;
  type: ImportFieldType;
  allowed: ImportFieldType[];
  decimals: number;
  headerlessType: ImportFieldType;
  headerlessAllowed: ImportFieldType[];
  headerlessDecimals: number;
};

const PREVIEW_ROWS = 50; // rows sent back for the preview grid; ours
const MAX_CELL = 100_000; // the long text limit in fields.ts (cellValueSchemas.multilineText)
const MAX_LINE = 10_000; // single line text and URL
const MAX_SHORT = 1_000; // phone number / email

/** A problem with the file itself; the controller turns it into an HTTP answer with this status. */
export class ImportError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// The file, one row at a time (each row = an array of strings). csv-parse handles the hard parts of CSV: commas
// and line breaks inside "quoted values", "" for a quote, a UTF-8 BOM at the start (Excel writes one).
// It's a stream: only a small piece of the file is in memory at once, however big the file is.
// relax_column_count: a row with fewer or more values than the header is fine (missing = empty, extra = ignored).
export function csvRows(path: string): AsyncIterable<string[]> {
  return createReadStream(path).pipe(
    parse({ bom: true, relax_column_count: true, skip_empty_lines: true, max_record_size: 1_000_000 }),
  );
}

const NUMBER = /^-?\d+(\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BOOLEAN = new Set(['true', 'false', 'yes', 'no', 'checked', 'unchecked']);
const TRUE = new Set(['true', 'yes', 'checked']);

// The types every value fits, so they're always allowed: any text can be kept as text (airtable.com offers phone
// number / URL / email for any column too)
const ALWAYS: ImportFieldType[] = ['singleLineText', 'multilineText', 'phoneNumber', 'url', 'email'];

// Guesses one column's type from all its values. It starts by believing "every type is still possible" and crosses
// types out as values disprove them (one bad value = not a number). Empty cells prove nothing.
class ColumnGuess {
  private number = true;
  private checkbox = true;
  private date = true;
  private seen = false; // at least one non-empty value
  decimals = 0; // the most digits after the point (the number field's precision, 0-8)

  add(raw: string) {
    const value = raw.trim();
    if (value === '') return;
    this.seen = true;
    if (this.number) {
      if (NUMBER.test(value)) this.decimals = Math.min(8, Math.max(this.decimals, value.split('.')[1]?.length ?? 0));
      else this.number = false;
    }
    if (this.checkbox && !BOOLEAN.has(value.toLowerCase())) this.checkbox = false;
    if (this.date && !isDate(value)) this.date = false;
  }

  /** A copy that can take more values without changing this one (header line off = one more value) */
  clone() {
    return Object.assign(new ColumnGuess(), this);
  }

  // Every type ALL the values fit. An all-empty column "fits" everything, but only text is worth offering for it.
  get allowed(): ImportFieldType[] {
    const types = [...ALWAYS];
    if (!this.seen) return types;
    if (this.checkbox) types.push('checkbox');
    if (this.number) types.push('number');
    if (this.date) types.push('date');
    return types;
  }

  get type(): ImportFieldType {
    if (!this.seen) return 'multilineText'; // an all-empty column
    if (this.checkbox) return 'checkbox';
    if (this.number) return 'number';
    if (this.date) return 'date';
    return 'multilineText'; // airtable.com also makes every text column "Long text" (seen in the preview)
  }
}

// 2026-01-05 yes; 2026-02-30 no (the regex alone would accept it, so the date must survive a round trip)
function isDate(value: string) {
  if (!DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** One CSV value → the cell value for its field's type, or undefined = an empty cell (not stored). */
export function toCell(type: ImportFieldType, raw: string): unknown {
  const value = raw.trim();
  if (value === '') return undefined;
  switch (type) {
    case 'number':
      return Number(value);
    case 'checkbox':
      return TRUE.has(value.toLowerCase()) ? true : undefined; // unchecked = empty, like a new checkbox cell
    case 'date':
      return value;
    case 'singleLineText':
      return raw.trim().replace(/\s*\r?\n\s*/g, ' ').slice(0, MAX_LINE); // one line: line breaks become spaces
    case 'url':
      return value.slice(0, MAX_LINE);
    case 'phoneNumber':
    case 'email':
      return value.slice(0, MAX_SHORT);
    case 'multilineText':
      return raw.slice(0, MAX_CELL); // long text keeps its own spaces and line breaks
  }
}

/** Names for the new fields: trimmed, a blank one becomes "Field 3", and a repeated one gets " 2" (field names in a
 *  table must differ). Used for the header line, and again for the names typed in the preview. 250 = room for " 2". */
export function fieldNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw, i) => {
    const base = raw.trim().slice(0, 250) || `Field ${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** Reads the whole file once: field names, allowed + guessed types (both versions), the data row count and the
 *  first rows. */
export async function analyzeCsv(path: string) {
  let header: string[] | null = null;
  let guesses: ColumnGuess[] = [];
  const rows: string[][] = [];
  let rowCount = 0;

  // for await = Python's "async for": the next row is read from the stream only when the loop asks for it
  for await (const record of csvRows(path)) {
    if (!header) {
      header = record;
      if (header.length > IMPORT_MAX_COLUMNS) {
        throw new ImportError(400, `This file has more than ${IMPORT_MAX_COLUMNS} columns.`);
      }
      guesses = header.map(() => new ColumnGuess());
      continue;
    }
    rowCount++;
    if (rowCount > IMPORT_MAX_ROWS) {
      throw new ImportError(400, `This file has more than ${IMPORT_MAX_ROWS.toLocaleString('en-US')} rows.`);
    }
    guesses.forEach((guess, i) => guess.add(record[i] ?? ''));
    if (rows.length < PREVIEW_ROWS) rows.push(guesses.map((_, i) => record[i] ?? ''));
  }
  if (!header) throw new ImportError(400, 'This file is empty.');

  const headerLine = header;
  const names = fieldNames(headerLine);
  const columns: ImportColumn[] = guesses.map((guess, i) => {
    // Header line off: the same column with the header's text as one more value
    const headerless = guess.clone();
    headerless.add(headerLine[i] ?? '');
    return {
      name: names[i],
      header: headerLine[i] ?? '',
      type: guess.type,
      allowed: guess.allowed,
      decimals: guess.decimals,
      headerlessType: headerless.type,
      headerlessAllowed: headerless.allowed,
      headerlessDecimals: headerless.decimals,
    };
  });
  return { columns, rowCount, rows };
}

type Upload = {
  userId: string;
  path: string;
  fileName: string;
  columns: ImportColumn[];
  expiresAt: number;
};

const UPLOAD_TTL = 60 * 60 * 1000; // an upload waits 1 hour for "Import" (ours), then its file is deleted

// Uploads waiting for step 2, in the API's memory: a Map = a Python dict (upload id → who uploaded it, where the
// file is, its columns). @Injectable + one provider in TablesModule = ONE store shared by every request.
// A restart forgets them (the user then uploads again): fine for a file that lives a few minutes.
@Injectable()
export class ImportStore {
  private uploads = new Map<string, Upload>();
  private dir = join(tmpdir(), 'airtable-imports'); // the OS temp folder, never inside the project

  /** A fresh upload id and the file path to save it under. randomUUID = impossible to guess. */
  async newFile() {
    await mkdir(this.dir, { recursive: true });
    const id = randomUUID();
    return { id, path: join(this.dir, `${id}.csv`) };
  }

  add(id: string, upload: Omit<Upload, 'expiresAt'>) {
    this.sweep();
    this.uploads.set(id, { ...upload, expiresAt: Date.now() + UPLOAD_TTL });
  }

  /** The upload if it's theirs and still waiting. It STAYS in the store: a refused import can be fixed and sent again. */
  get(id: string, userId: string): Upload | null {
    const upload = this.uploads.get(id);
    if (!upload || upload.userId !== userId || upload.expiresAt < Date.now()) return null;
    return upload;
  }

  /** Takes the upload OUT of the store (so the same upload can't be imported twice), or null if it isn't theirs. */
  take(id: string, userId: string): Upload | null {
    const upload = this.get(id, userId);
    if (upload) this.uploads.delete(id);
    return upload;
  }

  // Expired uploads: forget them and delete their files (runs on every new upload; no timer needed)
  private sweep() {
    for (const [id, upload] of this.uploads) {
      if (upload.expiresAt < Date.now()) {
        this.uploads.delete(id);
        void rm(upload.path, { force: true });
      }
    }
  }
}