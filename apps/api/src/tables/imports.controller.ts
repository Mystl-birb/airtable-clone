import { Controller, Post, Req, Res } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import { CsvError } from 'csv-parse';
import type { Prisma } from '@prisma/client';
import { IMPORT_MAX_BYTES, contract, type ImportPreview } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';
import { ImportError, ImportStore, analyzeCsv, csvRows, fieldNames, toCell } from './csv-import';
import { excelToCsv } from './excel-to-csv';
import { TABLE_WITH_VIEWS } from './tables.controller';

const TOO_BIG = `This file is bigger than ${IMPORT_MAX_BYTES / 1024 / 1024} MB.`;
const BATCH = 5000; // rows per INSERT (ours): 20 statements for 100k rows

// "+ Add or import" → CSV file (lesson 33c), in two steps:
//   1. POST /api/imports: the browser sends the file; we save it, read it once and answer columns + guessed types.
//   2. POST /api/imports/:id/table: "Next" → a new table from that file (fields, then every row in batches).
@Controller()
export class ImportsController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
    private store: ImportStore,
  ) {}

  // Step 1. A plain Nest route, not ts-rest: the request body is the raw file (Content-Type: text/csv), not JSON.
  // Nest only parses JSON and form bodies, so this request arrives unread and we can STREAM it to disk: Node holds
  // a few KB at a time, never the whole file. @Res() = we write the answer ourselves (res.status(...).json(...)).
  @Post('imports')
  async upload(@Req() req: Request, @Res() res: Response) {
    const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
    if (!user) return res.status(401).json({ message: 'Not logged in' });
    // 413 = "Payload Too Large". Content-Length is the size the browser announces; byteLimit() below also counts
    // what really arrives, in case a client lies.
    if (Number(req.headers['content-length'] ?? 0) > IMPORT_MAX_BYTES) return res.status(413).json({ message: TOO_BIG });

    const fileName = readFileName(req.headers['x-file-name']);
    // Excel (ours): only the .xlsx format (2007 and later, a zip of XML); the old binary .xls can't be read
    if (/\.xls$/i.test(fileName)) return res.status(400).json({ message: 'Save this file as .xlsx and try again.' });
    const excel = /\.xlsx$/i.test(fileName);
    const { id, path } = await this.store.newFile();
    const xlsxPath = `${path}.xlsx`; // the Excel file as uploaded; `path` gets the CSV made from it
    try {
      // pipeline = connect the streams (request → size check → file) and wait until the last byte is written.
      // It also cleans up all three if one fails (Python: shutil.copyfileobj, plus the error handling).
      await pipeline(req, byteLimit(IMPORT_MAX_BYTES), createWriteStream(excel ? xlsxPath : path));
      if (excel) await excelToCsv(xlsxPath, path); // from here on, an Excel upload is a CSV upload
      const csv = await analyzeCsv(path);
      this.store.add(id, { userId: user.id, path, fileName, columns: csv.columns });

      const body: ImportPreview = {
        id,
        fileName,
        rowCount: csv.rowCount,
        columns: csv.columns.map(({ decimals, headerlessDecimals, ...column }) => column), // decimals stay here
        rows: csv.rows,
      };
      return res.status(201).json(body);
    } catch (error) {
      await rm(path, { force: true }); // nothing half-saved stays on disk
      // The user cancelled the upload (the body stopped before its end): nobody is waiting for an answer
      if (req.readableAborted) return;
      if (error instanceof ImportError) return res.status(error.status).json({ message: error.message });
      if (error instanceof CsvError) return res.status(400).json({ message: "This file couldn't be read as CSV." });
      throw error; // anything else is our bug: Nest answers 500 and logs it
    } finally {
      if (excel) await rm(xlsxPath, { force: true }); // only its CSV copy is kept (for step 2)
    }
  }

  // Step 2: the table, its fields and all rows in ONE transaction: if row 80,000 fails, there is no half-made table.
  @TsRestHandler(contract.imports.createTable)
  createTable(@Req() req: Request) {
    return tsRestHandler(contract.imports.createTable, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const base = await this.prisma.base.findFirst({
        where: { id: body.baseId, deletedAt: null, workspace: { ownerId: user.id } },
        select: { id: true, tables: { where: { deletedAt: null }, select: { name: true, position: true } } },
      });
      if (!base) return { status: 404, body: { message: 'Base not found' } };

      const expired = { status: 404 as const, body: { message: 'This upload has expired. Upload the file again.' } };
      const waiting = this.store.get(params.id, user.id);
      if (!waiting) return expired;

      // Check the preview's choices against what the API found in the WHOLE file (the browser only saw 50 rows,
      // and a request can be hand-made): each column once, a type its values fit, no checkbox as the primary.
      const seen = new Set<number>();
      for (const [i, field] of body.fields.entries()) {
        const column = waiting.columns[field.column];
        if (!column || seen.has(field.column)) return { status: 400, body: { message: 'Unknown or repeated column.' } };
        seen.add(field.column);
        const allowed = body.useHeaderRow ? column.allowed : column.headerlessAllowed;
        if (!allowed.includes(field.type) || (i === 0 && field.type === 'checkbox')) {
          return { status: 400, body: { message: `The field "${field.name || column.name}" can't be that type.` } };
        }
      }
      const upload = this.store.take(params.id, user.id); // all good: from here on the upload is used up
      if (!upload) return expired;
      const names = fieldNames(body.fields.map((field) => field.name));

      // The table is named after the file ("people.csv" / "people.xlsx" → "people"; ours, airtable.com's name was
      // not seen). A name already used in the base gets " 2", " 3"...
      const stem = upload.fileName.replace(/\.(csv|xlsx)$/i, '').trim().slice(0, 240) || 'Imported table';
      const taken = new Set(base.tables.map((t) => t.name));
      let name = stem;
      for (let n = 2; taken.has(name); n++) name = `${stem} ${n}`;
      const position = Math.max(-1, ...base.tables.map((t) => t.position)) + 1;

      try {
        const table = await this.prisma.$transaction(
          async (tx) => {
            const created = await tx.table.create({
              data: { baseId: base.id, name, position, views: { create: [{ name: 'Grid view', position: 0 }] } },
              select: { id: true },
            });

            // One field per chosen column, in the preview's order; the first one is the primary field
            const fieldIds: string[] = [];
            for (const [i, chosen] of body.fields.entries()) {
              const column = upload.columns[chosen.column];
              const decimals = body.useHeaderRow ? column.decimals : column.headerlessDecimals;
              const field = await tx.field.create({
                data: {
                  tableId: created.id,
                  name: names[i],
                  type: chosen.type,
                  // allowNegative: a CSV can hold negatives, so imported numbers allow them (ours, lesson 41)
                  options: chosen.type === 'number' ? { precision: decimals, allowNegative: true } : {},
                  isPrimary: i === 0,
                  position: i,
                },
                select: { id: true },
              });
              fieldIds.push(field.id);
            }

            // The rows: read the file again as a stream, and every 5000 rows send them in ONE statement
            let batch: Record<string, unknown>[] = [];
            let start = 0; // the position of the batch's first row
            let isHeader = body.useHeaderRow; // header line off = the first line is a row like the others
            for await (const record of csvRows(upload.path)) {
              if (isHeader) {
                isHeader = false;
                continue;
              }
              const cells: Record<string, unknown> = {};
              body.fields.forEach((chosen, i) => {
                const value = toCell(chosen.type, record[chosen.column] ?? '');
                if (value !== undefined) cells[fieldIds[i]] = value;
              });
              batch.push(cells);
              if (batch.length === BATCH) {
                await insertRows(tx, created.id, batch, start);
                start += batch.length;
                batch = [];
              }
            }
            if (batch.length > 0) await insertRows(tx, created.id, batch, start);

            return tx.table.findUniqueOrThrow({ where: { id: created.id }, select: TABLE_WITH_VIEWS });
          },
          { timeout: 120_000 }, // Prisma's default 5 s is far too short for 100k rows
        );
        return { status: 201, body: table };
      } finally {
        await rm(upload.path, { force: true }); // done (or failed): the file is never needed again
      }
    });
  }
}

// A stream step that passes bytes through and fails once more than `max` have gone by
function byteLimit(max: number) {
  let total = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      total += chunk.length;
      if (total > max) done(new ImportError(413, TOO_BIG));
      else done(null, chunk);
    },
  });
}

// The browser sends the file's name in an X-File-Name header, encodeURIComponent'ed (headers can't hold every
// character). Only the name is kept, never a path.
function readFileName(header: unknown) {
  let name = typeof header === 'string' ? header : '';
  try {
    name = decodeURIComponent(name);
  } catch {
    name = '';
  }
  return name.replace(/[\\/]/g, '').trim().slice(0, 255) || 'Imported table.csv';
}

// Up to 5000 rows in ONE INSERT: the rows travel as one JSON array parameter, and jsonb_array_elements turns it
// back into rows inside Postgres. WITH ORDINALITY numbers them 1, 2, 3... in array order, which gives each row its
// position. One parameter instead of 6 per row (Postgres allows at most 65,535 parameters in a statement).
function insertRows(tx: Prisma.TransactionClient, tableId: string, rows: Record<string, unknown>[], start: number) {
  return tx.$executeRaw`
    INSERT INTO "Record" (id, "tableId", cells, position, "createdAt", "updatedAt")
    SELECT gen_random_uuid()::text, ${tableId}, e.value, ${start}::int + e.n::int - 1, now(), now()
    FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) WITH ORDINALITY AS e(value, n)`;
}