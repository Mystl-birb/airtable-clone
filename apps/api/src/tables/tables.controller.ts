import { randomUUID } from 'node:crypto';
import { Controller, Req, type OnModuleInit } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import { Prisma, type Field } from '@prisma/client';
import {
  CREATABLE_FIELD_TYPES,
  FieldSummary,
  GROUP_ROWS_MAX,
  GroupRow,
  TEST_COLLABORATOR,
  cellSchema,
  cleanCells,
  contract,
  defaultCells,
  fieldOptionsSchemas,
  nextChoiceColor,
  NO_FILTERS,
  ViewFilters,
  type FieldType,
  mapFilterConditions,
  SEARCH_ROWS_MAX,
} from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';
import { convertCells } from './convert-cells';
import { defaultTable } from './default-table';
import { fakeCellsSql } from './fake-cells';
import { groupQueryParts, sortOrderSql } from './sort-sql';
import { filterWhereSql } from './filter-sql';
import { ensureSearchIndex, searchMatchSql } from './search-sql';

// jsonb can hold any JSON (a number, an array...). Cells must be an object, so anything else becomes {}.
function toObject(value: Prisma.JsonValue): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// Database row → the contract's FieldSummary, checked by its zod schema (lesson 27): the type must be known and
// the options must fit it (defaults fill in what's missing, so lesson 26's {} options are fine).
// A row that still doesn't fit shows as a plain text field instead of breaking the whole table.
export function toFieldSummary(field: Field): FieldSummary {
  const { id, name, isPrimary } = field;
  const parsed = FieldSummary.safeParse({ id, name, isPrimary, type: field.type, options: field.options });
  return parsed.success ? parsed.data : { id, name, isPrimary, type: 'singleLineText', options: {} };
}

// Lesson 44 (moved out of addField, now updateField and restoreField use it too): a type's options checked by its
// schema, plus what a schema can't check alone (lesson 42: every option id once, a default that is one of them).
// Prisma.InputJsonObject = "an object Prisma can save in a Json column". Python comparison: a function that
// returns either the cleaned data or an error message.
function checkOptions(type: FieldType, raw: unknown): { data: Prisma.InputJsonObject } | { message: string } {
  const options = fieldOptionsSchemas[type].safeParse(raw);
  if (!options.success) return { message: options.error.issues[0]?.message ?? 'Invalid field options' };
  if (type === 'singleSelect') {
    const { choices, defaultValue } = fieldOptionsSchemas.singleSelect.parse(options.data);
    const ids = new Set(choices.map((c) => c.id));
    if (ids.size !== choices.length) return { message: 'Two options have the same id' };
    if (defaultValue !== undefined && !ids.has(defaultValue)) {
      return { message: 'The default must be one of the options' };
    }
  }
  // Lesson 44b: the same rules for a multiple select, whose default is a list
  if (type === 'multipleSelects') {
    const { choices, defaultValue } = fieldOptionsSchemas.multipleSelects.parse(options.data);
    const ids = new Set(choices.map((c) => c.id));
    if (ids.size !== choices.length) return { message: 'Two options have the same id' };
    if (defaultValue?.some((id) => !ids.has(id))) return { message: 'The default must be one of the options' };
  }
  return { data: options.data };
}

// /api/tables/* routes. A table is visible only if its base is in one of the user's workspaces and not in the
// trash: the same owner-in-the-WHERE rule as the base routes, one relation further away (table → base → workspace).
// Since lesson 29b the table itself must not be deleted either (deletedAt: null).
// Lesson 30b: create and duplicate answer with the table's views too (the sidebar needs them at once).

// The Prisma select for "a table as the base page shows it": id, name and its views in sidebar order
export const TABLE_WITH_VIEWS = {
  id: true,
  name: true,
  views: { orderBy: { position: 'asc' }, select: { id: true, name: true, type: true } },
} satisfies Prisma.TableSelect;

@Controller()
export class TablesController implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // Lesson 49: Nest calls this once when the app starts: make sure the trigram index for Find in view exists
  onModuleInit() {
    ensureSearchIndex(this.prisma);
  }

  // The WHERE that says "this table, if this user may see it"
  private ownedTable(id: string, userId: string): Prisma.TableWhereInput {
    return { id, deletedAt: null, base: { deletedAt: null, workspace: { ownerId: userId } } };
  }

  // Lesson 47c: where one record stands in a view (the view's ?sort= and ?filter= strings, as the grid sends them).
  // - visible: does the filter let it through? One EXISTS on the record's own row: cheap, asked after every edit.
  // - locate: also its row number among the rows the view shows, and how many that is. row_number() numbers the
  //   view in the SAME order the pages use (sort, then position), so index i here = row i in the grid. That numbers
  //   the whole view (~70-100 ms on 100k rows), so only when the grid needs a place (a new row, a "Row filtered"
  //   row that matches again). Python comparison: rows = sorted(filter(match, table)); rows.index(record).
  private async placeInView(
    tableId: string,
    recordId: string,
    fields: FieldSummary[],
    sort: string | undefined,
    filter: string | undefined,
    locate: boolean,
  ): Promise<{ visible: boolean; index: number | null; total: number | null } | { error: string }> {
    const filtered = filterWhereSql(filter, fields);
    if ('error' in filtered) return filtered;
    const shown = filtered.where ? Prisma.sql`AND (${filtered.where})` : Prisma.empty;
    if (!locate) {
      if (!filtered.where) return { visible: true, index: null, total: null }; // no filter: everything shows
      const [row] = await this.prisma.$queryRaw<{ ok: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM "Record" WHERE id = ${recordId} ${shown}) AS ok`;
      return { visible: row.ok, index: null, total: null };
    }
    const order = sortOrderSql(sort, fields) ?? Prisma.raw('position');
    // ::int turns Postgres' bigint into a plain JavaScript number; i is NULL when the filter leaves the record out
    const [row] = await this.prisma.$queryRaw<{ i: number | null; n: number }[]>`
      WITH v AS (
        SELECT id, row_number() OVER (ORDER BY ${order}) - 1 AS i FROM "Record" WHERE "tableId" = ${tableId} ${shown}
      )
      SELECT (SELECT i FROM v WHERE id = ${recordId})::int AS i, (SELECT count(*) FROM v)::int AS n`;
    return { visible: row.i !== null, index: row.i, total: row.n };
  }

  // GET /api/tables/:id: the table + its fields in column order
  @TsRestHandler(contract.tables.get)
  get(@Req() req: Request) {
    return tsRestHandler(contract.tables.get, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        include: { fields: { orderBy: { position: 'asc' } } },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      return {
        status: 200,
        body: { id: table.id, name: table.name, baseId: table.baseId, fields: table.fields.map(toFieldSummary) },
      };
    });
  }

  
  // POST /api/tables/:id/fields (lesson 40): a new field after the last one.
  // - A blank name → "Field N", the first N from (number of fields + 1) that isn't taken (ours: airtable.com's
  //   default name wasn't measured).
  // - A name another field of this table already has (any upper / lower case) → 400 (ours).
  // - options = the form's settings checked by the type's schema; what's missing gets its default (lesson 41).
  //   Wrong settings (precision 12, a text default for a number...) → 400.
  // No record changes: cells live in one jsonb per record, so a new column is just a key no record has yet.
  // Python comparison: position = max((f.position for f in fields), default=-1) + 1.
  @TsRestHandler(contract.tables.addField)
  addField(@Req() req: Request) {
    return tsRestHandler(contract.tables.addField, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: { select: { name: true, position: true } } },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const taken = new Set(table.fields.map((f) => f.name.toLowerCase()));
      let name = body.name;
      if (!name) {
        let n = table.fields.length + 1;
        while (taken.has(`field ${n}`)) n++;
        name = `Field ${n}`;
      } else if (taken.has(name.toLowerCase())) {
        return { status: 400, body: { message: 'A field with this name already exists' } };
      }

      const options = checkOptions(body.type, body.options);
      if ('message' in options) return { status: 400, body: { message: options.message } };

      const position = Math.max(-1, ...table.fields.map((f) => f.position)) + 1;
      const field = await this.prisma.field.create({
        data: { tableId: table.id, name, type: body.type, options: options.data, position },
      });
      return { status: 201, body: toFieldSummary(field) };
    });
  }

  // PATCH /api/fields/:id (lesson 44): Edit field → Save. The field must be in a table of the user's.
  // In ONE transaction: the field's row is locked (FOR UPDATE, like addChoice: two saves at once take turns), then on
  // a type change every cell of the field is converted (convert-cells.ts), then the settings are saved. 100k records
  // = two SQL statements, not 100k Prisma calls:
  // - read: id + this field's value of every record that has one, in row order;
  // - write: ONE jsonb parameter { record id: new value }; jsonb_each turns it into rows (id, value) that the UPDATE
  //   joins on. null = the cell is emptied (jsonb minus the key), anything else is set with jsonb_set.
  // Python comparison: UPDATE ... FROM (VALUES ...) in psycopg, with the values sent as one JSON string.
  @TsRestHandler(contract.tables.updateField)
  updateField(@Req() req: Request) {
    return tsRestHandler(contract.tables.updateField, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const found = await this.prisma.field.findFirst({
        where: {
          id: params.id,
          table: { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: user.id } } },
        },
        select: { id: true, tableId: true },
      });
      if (!found) return { status: 404, body: { message: 'Field not found' } };

      return this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "Field" WHERE id = ${found.id} FOR UPDATE`;
          const row = await tx.field.findUnique({ where: { id: found.id } });
          if (!row) return { status: 404 as const, body: { message: 'Field not found' } };
          const old = toFieldSummary(row);

          // A new type must be one the + popup can create (an AI field can keep its type, not become one)
          const creatable: readonly FieldType[] = CREATABLE_FIELD_TYPES;
          if (body.type !== old.type && !creatable.includes(body.type)) {
            return { status: 400 as const, body: { message: "This field type can't be chosen" } };
          }
          const options = checkOptions(body.type, body.options);
          if ('message' in options) return { status: 400 as const, body: { message: options.message } };

          const name = body.name || old.name; // an emptied name box keeps the old name (ours)
          const taken = await tx.field.findFirst({
            where: { tableId: row.tableId, id: { not: row.id }, name: { equals: name, mode: 'insensitive' } },
            select: { id: true },
          });
          if (taken) return { status: 400 as const, body: { message: 'A field with this name already exists' } };

          // The options are already checked, so this parse can't fail: it only gives `next` its exact type
          let next = FieldSummary.parse({ id: old.id, name, isPrimary: old.isPrimary, type: body.type, options: options.data });
          if (next.type !== old.type) {
            const rows = await tx.$queryRaw<{ id: string; value: Prisma.JsonValue }[]>`
              SELECT id, cells -> ${old.id}::text AS value FROM "Record"
              WHERE "tableId" = ${row.tableId} AND cells -> ${old.id}::text IS NOT NULL
              ORDER BY position`;
            const converted = convertCells(old, next, rows);
            next = converted.field;
            if (Object.keys(converted.changes).length > 0) {
              await tx.$executeRaw`
                UPDATE "Record" AS r
                SET cells = CASE WHEN c.value = 'null'::jsonb THEN r.cells - ${old.id}::text
                                 ELSE jsonb_set(r.cells, ARRAY[${old.id}::text], c.value) END,
                    "updatedAt" = now()
                FROM jsonb_each(${JSON.stringify(converted.changes)}::jsonb) AS c(id, value)
                WHERE r.id = c.id AND r."tableId" = ${row.tableId}`;
            }
          }
          const saved = await tx.field.update({
            where: { id: old.id },
            data: { name: next.name, type: next.type, options: next.options },
          });
          return { status: 200 as const, body: toFieldSummary(saved) };
        },
        { timeout: 60_000 }, // Prisma's default 5 s is too short to convert 100k cells
      );
    });
  }

  // POST /api/fields/:id/delete (lesson 44): Delete field. Only the Field row is deleted: each record keeps the
  // cell under the field's id in its jsonb, and cleanCells hides it (no field with that id). That is what makes the
  // toast's undo cheap: restoreField makes the field again with the same id and the cells are simply back.
  // The primary field can't be deleted (its menu item is greyed out too). deleteMany: deleting a field that's
  // already gone deletes 0 rows instead of throwing.
  @TsRestHandler(contract.tables.deleteField)
  deleteField(@Req() req: Request) {
    return tsRestHandler(contract.tables.deleteField, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const row = await this.prisma.field.findFirst({
        where: {
          id: params.id,
          table: { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: user.id } } },
        },
      });
      if (!row) return { status: 404, body: { message: 'Field not found' } };
      if (row.isPrimary) return { status: 400, body: { message: "The primary field can't be deleted" } };

      await this.prisma.field.deleteMany({ where: { id: row.id } });
      return { status: 200, body: { field: toFieldSummary(row), position: row.position } };
    });
  }

  // POST /api/tables/:id/fields/restore (lesson 44): the "Field moved to trash" toast's undo. The field comes back
  // with its id, name, type, options and place. A field added since then may have taken that position (a new field
  // gets the last position + 1): every field from there on moves one place right first, so the restored one is
  // back where it was. P2002 = Prisma's "unique constraint failed": the id is in use (ids are unique in every table).
  @TsRestHandler(contract.tables.restoreField)
  restoreField(@Req() req: Request) {
    return tsRestHandler(contract.tables.restoreField, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: { select: { id: true, name: true } } },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const { field, position } = body;
      if (table.fields.some((f) => f.name.toLowerCase() === field.name.toLowerCase())) {
        return { status: 400, body: { message: 'A field with this name already exists' } };
      }
      const options = checkOptions(field.type, field.options);
      if ('message' in options) return { status: 400, body: { message: options.message } };

      try {
        const created = await this.prisma.$transaction(async (tx) => {
          await tx.field.updateMany({
            where: { tableId: table.id, position: { gte: position } },
            data: { position: { increment: 1 } },
          });
          return tx.field.create({
            data: { id: field.id, tableId: table.id, name: field.name, type: field.type, options: options.data, position },
          });
        });
        return { status: 201, body: toFieldSummary(created) };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          return { status: 400, body: { message: 'This field is already there' } };
        }
        throw e;
      }
    });
  }

    // GET /api/tables/:id/records?offset=&limit= (lesson 33): one page in row order + the table's row count.
  // ORDER BY position + OFFSET/LIMIT: Postgres walks the (tableId, position) index and skips `offset` entries, so
  // even the last page of 100k rows took ~15 ms on the local database. Sort by position ALONE: with a second key
  // (position, id) the index no longer gives the order and Postgres sorted all 100k rows instead (~70 ms).
  // Positions stay unique: the two routes that add rows to an existing table (generate, addRecord) take the same
  // per-table lock before reading MAX(position), and table create/duplicate fill a brand-new table.
  @TsRestHandler(contract.tables.records)
  records(@Req() req: Request) {
    return tsRestHandler(contract.tables.records, async ({ params, query }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // The fields come along: cleanCells needs them to check every cell against its column's type
      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      const fields = table.fields.map(toFieldSummary);

      // Prisma's findMany can't order by a value inside jsonb, so a sorted page is raw SQL. ${...} values are still
      // parameters ($1, $2...); only `order` is SQL text, and sortOrderSql made it from checked field ids.
      const order = sortOrderSql(query.sort, fields);
      // Lesson 47a: the view's filter conditions become a WHERE (filter-sql.ts). 400 = a broken ?filter=.
      const filter = filterWhereSql(query.filter, fields);
      if ('error' in filter) return { status: 400, body: { message: filter.error } };
      const where = filter.where
        ? Prisma.sql`"tableId" = ${table.id} AND (${filter.where})`
        : Prisma.sql`"tableId" = ${table.id}`;
      // The count and the page run at the same time (Promise.all = Python's asyncio.gather). Filtered, total = the
      // rows that match: the grid's height and "N records" follow it.
      const [total, records] = await Promise.all([
        filter.where
          ? this.prisma
              .$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Record" WHERE ${where}`
              .then((rows) => rows[0].n)
          : this.prisma.record.count({ where: { tableId: table.id } }),
        order || filter.where
          ? this.prisma.$queryRaw<{ id: string; cells: Prisma.JsonValue; createdAt: Date }[]>`
              SELECT id, cells, "createdAt" FROM "Record" WHERE ${where}
              ORDER BY ${order ?? Prisma.raw('position')} LIMIT ${query.limit} OFFSET ${query.offset}`
          : this.prisma.record.findMany({
              where: { tableId: table.id },
              orderBy: { position: 'asc' },
              skip: query.offset,
              take: query.limit,
              select: { id: true, cells: true, createdAt: true },
            }),
      ]);
      return {
        status: 200,
        body: {
          total,
          offset: query.offset,
          records: records.map((r) => ({
            id: r.id,
            cells: cleanCells(fields, toObject(r.cells)), // wrong-type or orphaned values never leave the API
            createdAt: r.createdAt.toISOString(),
          })),
        },
      };
    });
  }

  // POST /api/tables/:id/records/generate (lesson 33, ours): add `count` fake rows at the end of the table.
  // ONE INSERT ... SELECT over generate_series: Postgres makes all the rows itself (100k took ~4 s locally),
  // and one statement is all-or-nothing on its own: an error leaves no half-added rows.
  @TsRestHandler(contract.tables.generate)
  generate(@Req() req: Request) {
    return tsRestHandler(contract.tables.generate, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      const cells = fakeCellsSql(table.fields.map(toFieldSummary), Prisma.sql`s.start`);

      const added = await this.prisma.$transaction(
        async (tx) => {
          // One generator at a time per table: a second click waits here until the first one has finished, so the
          // two can't read the same MAX(position) and give out the same row numbers. The lock ends with the
          // transaction. hashtext turns the table id into the number an advisory lock needs.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${table.id}))`;
          // s.start = the first free position; the new rows get start, start + 1, ... start + count - 1.
          // ids: gen_random_uuid() (Prisma's cuid() only exists in JavaScript); updatedAt has no database default.
          return tx.$executeRaw`
            WITH s AS (SELECT COALESCE(MAX(position), -1) + 1 AS start FROM "Record" WHERE "tableId" = ${table.id})
            INSERT INTO "Record" (id, "tableId", cells, position, "createdAt", "updatedAt")
            SELECT gen_random_uuid()::text, ${table.id}, ${cells}, s.start + n, now(), now()
            FROM s, generate_series(0, ${body.count} - 1) AS n`;
        },
        { timeout: 60_000 }, // Prisma's default is 5 s, too short for 100k rows on a slow server
      );
      return { status: 201, body: { added } };
    });
  }
  // POST /api/tables/:id/records (lesson 34): the "+" row / the Add pill's +. One record at the end, empty except
  // for the fields with a default value (lesson 41: measured, a new row got "5.00" and "hello"; old rows don't).
  // Same lock as generate: two quick clicks (or a click during a generate) wait their turn here, so each new row
  // reads a MAX(position) nobody else is using. The count afterwards tells the grid the new row's index.
  // GET /api/tables/:id/groups (lesson 48): the group headers of a grouped view, in the rows' order. One GROUP BY
  // over the filtered rows (sort-sql.ts groupQueryParts); the grid adds up the counts to know where each group
  // starts. Tested on 100k rows: see CLAUDE.md. LIMIT one more than the cap, to know whether the list was cut.
  @TsRestHandler(contract.tables.groups)
  groups(@Req() req: Request) {
    return tsRestHandler(contract.tables.groups, async ({ params, query }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      const fields = table.fields.map(toFieldSummary);
      const parts = groupQueryParts(query.groups, fields);
      if (!parts) return { status: 200, body: { groups: [], truncated: false } }; // no usable level: one big list
      const filter = filterWhereSql(query.filter, fields);
      if ('error' in filter) return { status: 400, body: { message: filter.error } };
      const where = filter.where
        ? Prisma.sql`"tableId" = ${table.id} AND (${filter.where})`
        : Prisma.sql`"tableId" = ${table.id}`;
      const rows = await this.prisma.$queryRaw<{ values: unknown[]; count: number; sums: Record<string, number | null> }[]>`
        SELECT ${parts.select} FROM "Record" WHERE ${where}
        GROUP BY ${parts.groupBy} ORDER BY ${parts.orderBy} LIMIT ${GROUP_ROWS_MAX + 1}`;
      const groups: GroupRow[] = rows
        .slice(0, GROUP_ROWS_MAX)
        .map((r) => ({ values: r.values, count: r.count, sums: r.sums }));
      return { status: 200, body: { groups, truncated: rows.length > GROUP_ROWS_MAX } };
    });
  }

  // GET /api/tables/:id/search?q=&sort=&filter= (lesson 49): Find in view. The browser never has all 100k rows, so
  // the server finds the matches and says WHERE they are: each matching row's number in the view's order (the
  // same sort + filter as the pages, so row i here = row i in the grid) and which fields matched.
  // m = the matching rows (index prefilter, then the exact per-field test); v = every shown row numbered with
  // row_number() over the view's ORDER BY (like placeInView). LIMIT one more than the cap, to know it was cut.
  // Python comparison: like annotating a Django queryset with Window(RowNumber(), order_by=...) and filtering it.
  @TsRestHandler(contract.tables.search)
  search(@Req() req: Request) {
    return tsRestHandler(contract.tables.search, async ({ params, query }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      const fields = table.fields.map(toFieldSummary);
      const filter = filterWhereSql(query.filter, fields);
      if ('error' in filter) return { status: 400, body: { message: filter.error } };
      const match = searchMatchSql(query.q, fields);
      if (!match) return { status: 200, body: { rows: [], truncated: false } };
      const shown = filter.where ? Prisma.sql`AND (${filter.where})` : Prisma.empty;
      const order = sortOrderSql(query.sort, fields) ?? Prisma.raw('position');
      const rows = await this.prisma.$queryRaw<{ i: number; f: string[] }[]>`
        WITH m AS (
          SELECT id, ${match.fieldIds} AS f FROM "Record"
          WHERE "tableId" = ${table.id} ${shown} AND ${match.prefilter}
        ),
        v AS (
          SELECT id, (row_number() OVER (ORDER BY ${order}) - 1)::int AS i FROM "Record"
          WHERE "tableId" = ${table.id} ${shown}
        )
        SELECT v.i, m.f FROM m JOIN v ON v.id = m.id
        WHERE cardinality(m.f) > 0 ORDER BY v.i LIMIT ${SEARCH_ROWS_MAX + 1}`;
      return {
        status: 200,
        body: {
          rows: rows.slice(0, SEARCH_ROWS_MAX).map((r) => ({ index: r.i, fieldIds: r.f })),
          truncated: rows.length > SEARCH_ROWS_MAX,
        },
      };
    });
  }

  @TsRestHandler(contract.tables.addRecord)
  addRecord(@Req() req: Request) {
    return tsRestHandler(contract.tables.addRecord, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      // Lesson 43: body.today = the user's date, for date fields that default to the current date
      // Lesson 44b: who "Current user" is. For now the test user (the only one in the list); with real accounts in
      // the list (lesson 52) this becomes user.id, the person adding the row.
      const fields = table.fields.map(toFieldSummary);
      const cells = defaultCells(fields, body.today, TEST_COLLABORATOR.id) as Record<string, Prisma.InputJsonValue>;
      // Lesson 48: a group's "+" row brings that group's values; each must fit its field (cellSchema; a computed
      // field like created time never does), one that doesn't is skipped. null = the empty group: no value.
      for (const [fieldId, value] of Object.entries(body.cells ?? {})) {
        const field = fields.find((f) => f.id === fieldId);
        if (!field || value === null || field.type === 'aiText') continue;
        const parsed = cellSchema(field).safeParse(value);
        if (parsed.success) cells[fieldId] = parsed.data as Prisma.InputJsonValue;
      }

      const near = body.near;
      const result = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${table.id}))`;
        let position: number;
        if (near) {
          // Insert above / below, Duplicate: the new row takes the place right before / after the record, and every
          // row from that place on moves down one (ONE UPDATE; positions stay unique because of the lock).
          // Python comparison: list.insert(i, row) instead of list.append(row).
          const other = await tx.record.findFirst({
            where: { id: near.recordId, tableId: table.id },
            select: { position: true, cells: true },
          });
          if (!other) return null;
          position = near.side === 'below' || near.duplicate ? other.position + 1 : other.position;
          await tx.$executeRaw`
            UPDATE "Record" SET position = position + 1 WHERE "tableId" = ${table.id} AND position >= ${position}`;
          if (near.duplicate) {
            // the same cells (as stored), the primary text + " copy" (measured in the user's screenshot)
            const copy = { ...(other.cells as Record<string, Prisma.InputJsonValue>) };
            const primary = fields.find((f) => f.isPrimary);
            const name = primary && copy[primary.id];
            if (primary && typeof name === 'string') copy[primary.id] = `${name} copy`;
            for (const key of Object.keys(cells)) delete cells[key];
            Object.assign(cells, copy);
          }
        } else {
          const last = await tx.record.aggregate({ where: { tableId: table.id }, _max: { position: true } });
          position = (last._max.position ?? -1) + 1;
        }
        const record = await tx.record.create({
          data: { tableId: table.id, position, cells },
          select: { id: true, createdAt: true },
        });
        const total = await tx.record.count({ where: { tableId: table.id } });
        // its row number by position: the rows before it (= total - 1 when it went at the end)
        const index = near ? await tx.record.count({ where: { tableId: table.id, position: { lt: position } } }) : total - 1;
        return { record, total, index };
      });
      if (!result) return { status: 404, body: { message: 'Record not found' } };
      const { record, total, index } = result;
      const row = { id: record.id, cells, createdAt: record.createdAt.toISOString() };
      // Lesson 47c: sorted or filtered, the new row's place (or whether it shows at all) comes from the view. After
      // the transaction: the row is saved, the lock is free, and the numbering only reads.
      if (body.sort || body.filter) {
        const place = await this.placeInView(table.id, record.id, fields, body.sort, body.filter, true);
        if ('error' in place) return { status: 400, body: { message: place.error } };
        return { status: 201, body: { record: row, total: place.total ?? total, index: place.index } };
      }
      return { status: 201, body: { record: row, total, index } }; // by position
    });
  }

  // POST /api/tables/:id/records/delete (lesson 36): the record menu's Delete record (one id for now, several once
  // rows can be selected). Gone for good: no trash or undo for records (ours; airtable.com has Ctrl+Z).
  // tableId in the WHERE: an id from another table (or another user's) is simply not deleted.
  // The positions of the rows after it are left as they are: the grid orders by position, and a gap changes nothing.
  // Python comparison: Record.objects.filter(id__in=ids, table_id=t).delete() in Django.
  @TsRestHandler(contract.tables.deleteRecords)
  deleteRecords(@Req() req: Request) {
    return tsRestHandler(contract.tables.deleteRecords, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const { count } = await this.prisma.record.deleteMany({
        where: { tableId: table.id, id: { in: body.recordIds } },
      });
      const total = await this.prisma.record.count({ where: { tableId: table.id } });
      return { status: 200, body: { deleted: count, total } };
    });
  }

    // POST /api/tables/:id/records/delete-rows (lesson 39): "Delete all selected records". The rows come as ranges of
  // row numbers (0 = first, in the grid's order: position). ONE statement:
  // - `ordered` numbers this table's rows 0, 1, 2… with row_number() over position, the order the grid shows;
  // - jsonb_to_recordset turns the ranges JSON into a little table (from, to) Postgres can join against;
  // - DELETE … USING keeps the rows whose number falls in any range. A row in two ranges is still deleted once.
  // Python comparison: [r for i, r in enumerate(rows) if any(a <= i <= b for a, b in ranges)], done by Postgres.
  // 70 ms to number 100k rows (measured locally), so "select all" on 100k is one request.
  @TsRestHandler(contract.tables.deleteRows)
  deleteRows(@Req() req: Request) {
    return tsRestHandler(contract.tables.deleteRows, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true }, // lesson 46: the sort needs the fields
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const fields = table.fields.map(toFieldSummary);
      const order = sortOrderSql(body.sort, fields) ?? Prisma.raw('position');
      // Lesson 47a: number only the rows the view shows, so row N here is row N in the grid
      const filter = filterWhereSql(body.filter, fields);
      if ('error' in filter) return { status: 400, body: { message: filter.error } };
      const shown = filter.where ? Prisma.sql`AND (${filter.where})` : Prisma.empty;
      const deleted = await this.prisma.$executeRaw`
        WITH ordered AS (
          SELECT id, row_number() OVER (ORDER BY ${order}) - 1 AS i FROM "Record"
           WHERE "tableId" = ${table.id} ${shown}
        )
        DELETE FROM "Record" AS r
         USING ordered AS o, jsonb_to_recordset(${JSON.stringify(body.ranges)}::jsonb) AS g("from" int, "to" int)
         WHERE r.id = o.id AND o.i BETWEEN g."from" AND g."to"`;
      const total = await this.prisma.record.count({ where: { tableId: table.id } });
      return { status: 200, body: { deleted, total } };
    });
  }

  // PATCH /api/records/:id (lesson 35): one cell. The record must be in one of the user's tables (owner in the
  // WHERE, as everywhere), the field must be in that table, and the value must fit the field's type.
  // The write is ONE statement that merges the key into the jsonb (cells || {fieldId: value}), never "read the
  // cells, change one, write them all back": two quick edits to different cells of the same row would otherwise
  // race, and the second write would put the first cell back. Python comparison: d.update({k: v}) done by Postgres.
  @TsRestHandler(contract.tables.updateCell)
  updateCell(@Req() req: Request) {
    return tsRestHandler(contract.tables.updateCell, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const record = await this.prisma.record.findFirst({
        where: {
          id: params.id,
          table: { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: user.id } } },
        },
        select: { id: true, tableId: true, createdAt: true, table: { select: { fields: true } } },
      });
      if (!record) return { status: 404, body: { message: 'Record not found' } };
      const fields = record.table.fields.map(toFieldSummary);
      const field = fields.find((f) => f.id === body.fieldId);
      if (!field) return { status: 404, body: { message: 'Field not found' } };
      if (field.type === 'aiText') return { status: 400, body: { message: 'This field is filled in by AI.' } };

      let sql: Prisma.Sql;
      if (body.value === null) {
        sql = Prisma.sql`cells - ${field.id}::text`; // jsonb minus a key = that cell emptied
      } else {
        const parsed = cellSchema(field).safeParse(body.value);
        if (!parsed.success) {
          return { status: 400, body: { message: parsed.error.issues[0]?.message ?? 'Not a valid value' } };
        }
        // Lesson 41: "Allow negative numbers" off → a negative is refused. Checked here and not in cellSchema, so
        // cells that already hold a negative (imported, or saved before the setting) still show (ours).
        if (field.type === 'number' && !field.options.allowNegative && (parsed.data as number) < 0) {
          return { status: 400, body: { message: 'Negative numbers are not allowed in this field' } };
        }
        // Lesson 44b: a User cell takes only the base's users: for now the fixed test user alone (user's request)
        if (field.type === 'singleCollaborator') {
          const ids = ([] as string[]).concat(parsed.data as string | string[]);
          if (ids.some((id) => id !== TEST_COLLABORATOR.id)) {
            return { status: 400, body: { message: 'Not a user of this base' } };
          }
        }
        sql = Prisma.sql`cells || jsonb_build_object(${field.id}::text, ${JSON.stringify(parsed.data)}::jsonb)`;
      }
      const [row] = await this.prisma.$queryRaw<{ cells: Prisma.JsonValue }[]>`
        UPDATE "Record" SET cells = ${sql}, "updatedAt" = now() WHERE id = ${record.id} RETURNING cells`;
      // Lesson 47c: after the write, does the view's filter still let the row through? (+ its place, on request)
      const place = await this.placeInView(record.tableId, record.id, fields, body.sort, body.filter, !!body.locate);
      if ('error' in place) return { status: 400, body: { message: place.error } };
      return {
        status: 200,
        body: {
          record: {
            id: record.id,
            cells: cleanCells(fields, toObject(row.cells)),
            createdAt: record.createdAt.toISOString(),
          },
          visible: place.visible,
          index: place.index,
        },
      };
    });
  }

  // GET /api/tables/:id/collaborators (lesson 44b): who a User cell can hold. For now only the fixed test user (the
  // user's request: no real accounts in the list yet). Lesson 52 adds the shared users AFTER it (it stays on top).
  @TsRestHandler(contract.tables.collaborators)
  collaborators(@Req() req: Request) {
    return tsRestHandler(contract.tables.collaborators, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const table = await this.prisma.table.findFirst({ where: this.ownedTable(params.id, user.id), select: { id: true } });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      return { status: 200, body: [TEST_COLLABORATOR] };
    });
  }

  // POST /api/records/:id/choices (lesson 42): a select cell's "Add option: X". The option is added to the field and
  // put in the cell in ONE transaction. SELECT ... FOR UPDATE locks the field's row until the transaction ends: two
  // people adding options at the same moment take turns, so the second one reads the list WITH the first one's
  // option (read the list, add one, write it back would otherwise lose one of them). An option of that exact name
  // already there is used instead of a second one (ours). Python comparison: with transaction.atomic():
  // Field.objects.select_for_update().get(id=...) in Django.
  @TsRestHandler(contract.tables.addChoice)
  addChoice(@Req() req: Request) {
    return tsRestHandler(contract.tables.addChoice, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const record = await this.prisma.record.findFirst({
        where: {
          id: params.id,
          table: { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: user.id } } },
        },
        select: { id: true, tableId: true, createdAt: true },
      });
      if (!record) return { status: 404, body: { message: 'Record not found' } };

      return this.prisma.$transaction(async (tx) => {
        // FOR UPDATE: two options added at the same moment wait for each other, so neither overwrites the other
        await tx.$queryRaw`
          SELECT id FROM "Field" WHERE id = ${body.fieldId} AND "tableId" = ${record.tableId} FOR UPDATE`;
        const row = await tx.field.findFirst({ where: { id: body.fieldId, tableId: record.tableId } });
        const field = row && toFieldSummary(row);
        if (!field) return { status: 404 as const, body: { message: 'Field not found' } };
        if (field.type !== 'singleSelect' && field.type !== 'multipleSelects') {
          return { status: 400 as const, body: { message: 'Only a select field has options' } };
        }

        let choice = field.options.choices.find((c) => c.name === body.name);
        if (!choice) {
          choice = {
            id: `sel${randomUUID().replace(/-/g, '').slice(0, 14)}`,
            name: body.name,
            color: nextChoiceColor(field.options.choices),
          };
          const options = { ...field.options, choices: [...field.options.choices, choice] };
          await tx.field.update({ where: { id: field.id }, data: { options } });
          field.options = options;
        }
        // Lesson 44b: a multiple select gets the option ADDED to the cell's list (read under the same transaction)
        let value: unknown = choice.id;
        if (field.type === 'multipleSelects') {
          const [cur] = await tx.$queryRaw<{ v: Prisma.JsonValue }[]>`
            SELECT cells -> ${field.id}::text AS v FROM "Record" WHERE id = ${record.id} FOR UPDATE`;
          const list = Array.isArray(cur?.v) ? cur.v.filter((id): id is string => typeof id === 'string') : [];
          value = list.includes(choice.id) ? list : [...list, choice.id];
        }
        const [updated] = await tx.$queryRaw<{ cells: Prisma.JsonValue }[]>`
          UPDATE "Record"
          SET cells = cells || jsonb_build_object(${field.id}::text, ${JSON.stringify(value)}::jsonb),
            "updatedAt" = now()
          WHERE id = ${record.id} RETURNING cells`;
        const fields = (await tx.field.findMany({ where: { tableId: record.tableId } })).map(toFieldSummary);
        return {
          status: 200 as const,
          body: {
            field,
            record: {
              id: record.id,
              cells: cleanCells(fields, toObject(updated.cells)),
              createdAt: record.createdAt.toISOString(),
            },
          },
        };
      });
    });
  }

  // POST /api/bases/:baseId/tables: "+ Add or import" → Start from scratch (lesson 29). The base must be the
  // user's and not in the trash; the new table goes to the end of the tab bar with the first free "Table N" name
  // (Table 1 + Table 2 → "Table 3"; if a table is already called "Table 3", it tries "Table 4"...).
  @TsRestHandler(contract.tables.create)
  create(@Req() req: Request) {
    return tsRestHandler(contract.tables.create, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const base = await this.prisma.base.findFirst({
        where: { id: params.baseId, deletedAt: null, workspace: { ownerId: user.id } },
        select: { id: true, tables: { where: { deletedAt: null }, select: { name: true, position: true } } },
      });
      if (!base) return { status: 404, body: { message: 'Base not found' } };

      const taken = new Set(base.tables.map((t) => t.name)); // a Set = Python's set: fast "is this in it?"
      let n = base.tables.length + 1;
      while (taken.has(`Table ${n}`)) n++;
      const position = Math.max(-1, ...base.tables.map((t) => t.position)) + 1; // -1 so an empty base gets 0

      // One nested create = one transaction: the table, its 6 fields, 3 records and Grid view, or nothing at all
      const table = await this.prisma.table.create({
        data: { ...defaultTable(`Table ${n}`, position), base: { connect: { id: base.id } } },
        select: TABLE_WITH_VIEWS,
      });
      return { status: 201, body: table };
    });
  }

  // PATCH /api/tables/:id: rename. updateMany with the owner check in the WHERE: count 0 = not the user's
  // table (or no such table), answered with the same 404 either way. The zod schema already trimmed the name.
  @TsRestHandler(contract.tables.rename)
  rename(@Req() req: Request) {
    return tsRestHandler(contract.tables.rename, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const { count } = await this.prisma.table.updateMany({
        where: this.ownedTable(params.id, user.id),
        data: { name: body.name },
      });
      if (count === 0) return { status: 404, body: { message: 'Table not found' } };

      const table = await this.prisma.table.findUniqueOrThrow({
        where: { id: params.id },
        select: { id: true, name: true },
      });
      return { status: 200, body: table };
    });
  }

  // POST /api/tables/:id/duplicate: "Duplicate table" (lesson 29b). The copy is "{name} copy" at the end of the
  // tab bar, with the same fields (new ids) and the same views (lesson 30b). With records: true every row is
  // copied too.
  // All in ONE transaction: if anything fails halfway, no half-copied table is left behind.
  @TsRestHandler(contract.tables.duplicate)
  duplicate(@Req() req: Request) {
    return tsRestHandler(contract.tables.duplicate, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const source = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        include: { fields: { orderBy: { position: 'asc' } }, views: { orderBy: { position: 'asc' } } },
      });
      if (!source) return { status: 404, body: { message: 'Table not found' } };

      const last = await this.prisma.table.aggregate({
        where: { baseId: source.baseId, deletedAt: null },
        _max: { position: true },
      });
      const position = (last._max.position ?? -1) + 1;

      // $transaction(async (tx) => ...) = an "interactive" transaction: every query that uses tx runs inside it
      const copy = await this.prisma.$transaction(async (tx) => {
        const table = await tx.table.create({
          data: { baseId: source.baseId, name: `${source.name} copy`, position },
          select: { id: true, name: true },
        });

        // Cells are keyed by field id ({ "fldA": "Buy milk" }), and the copied fields get NEW ids, so we keep a
        // map old id → new id (a Python dict) to rename the keys of every copied cell.
        const newFieldId: Record<string, string> = {};
        for (const field of source.fields) {
          const created = await tx.field.create({
            data: {
              tableId: table.id,
              name: field.name,
              type: field.type,
              options: field.options as Prisma.InputJsonValue, // jsonb in, jsonb out (never null: it has a default)
              isPrimary: field.isPrimary,
              position: field.position,
            },
            select: { id: true },
          });
          newFieldId[field.id] = created.id;
        }

        if (body.records) {
          // One INSERT ... SELECT: Postgres copies every row itself, so 3 rows or 100k rows (lesson 33) cost one
          // query, and no record ever travels to Node and back. For each row, jsonb_each splits the cells into
          // (key, value) pairs, the map turns each old field id into the new one, and jsonb_object_agg glues
          // them back into one object. ${...} values are sent as query parameters, never pasted into the SQL.
          // gen_random_uuid() makes the new ids in the database (Prisma's cuid() only exists in Node).
          const map = JSON.stringify(newFieldId);
          await tx.$executeRaw`
            INSERT INTO "Record" ("id", "tableId", "cells", "position", "createdAt", "updatedAt")
            SELECT gen_random_uuid()::text, ${table.id},
                   COALESCE(
                     (SELECT jsonb_object_agg(${map}::jsonb ->> c.key, c.value)
                        FROM jsonb_each(r."cells") AS c
                       WHERE ${map}::jsonb ->> c.key IS NOT NULL),
                     '{}'::jsonb),
                   r."position", now(), now()
              FROM "Record" AS r
             WHERE r."tableId" = ${source.id}`;
        }

        // The views, same names and order (lesson 30b). A table always has one, but just in case: "Grid view".
        // Their column widths (lesson 37) are keyed by field id, so each old id is swapped for its copy's id.
        const views =
          source.views.length > 0
            ? source.views
            : [
                {
                  name: 'Grid view',
                  type: 'grid' as const,
                  position: 0,
                  columnWidths: {},
                  hiddenFields: [],
                  fieldOrder: [],
                  sorts: [],
                  groups: [],
                  frozenColumns: 1,
                  headerHeight: 32,
                  autoSort: true,
                  filters: NO_FILTERS,
                },
              ];
        // lesson 45: the hidden fields and the field order are lists of field ids: each swapped the same way
        const copyIds = (json: Prisma.JsonValue) =>
          Array.isArray(json) ? json.flatMap((id) => (typeof id === 'string' && newFieldId[id] ? [newFieldId[id]] : [])) : [];
        // lesson 46: sorts name fields too: each one moves to its copy's field id
        const copySorts = (json: Prisma.JsonValue) =>
          Array.isArray(json)
            ? json.flatMap((s) =>
                s && typeof s === 'object' && !Array.isArray(s) && typeof s.fieldId === 'string' && newFieldId[s.fieldId]
                  ? [{ fieldId: newFieldId[s.fieldId], direction: s.direction === 'desc' ? 'desc' : 'asc' }]
                  : [],
              )
            : [];

      // lesson 47a/47b: filter conditions name fields too, also inside groups. Option / user ids in their values
      // stay the same: the copied fields keep their options.
      const copyFilters = (json: unknown) => {
        const parsed = ViewFilters.safeParse(json);
        if (!parsed.success) return NO_FILTERS;
        return {
          conjunction: parsed.data.conjunction,
          conditions: mapFilterConditions(parsed.data.conditions, (c) =>
            newFieldId[c.fieldId] ? { ...c, fieldId: newFieldId[c.fieldId] } : null,
          ),
        };
      };
        const copyWidths = (json: Prisma.JsonValue) => {
          const widths: Record<string, number> = {};
          for (const [fieldId, width] of Object.entries(toObject(json))) {
            if (newFieldId[fieldId] && typeof width === 'number') widths[newFieldId[fieldId]] = width;
          }
          return widths;
        };
        await tx.view.createMany({
          data: views.map((v) => ({
            tableId: table.id,
            name: v.name,
            type: v.type, // lesson 51: a list view stays a list view
            position: v.position,
            columnWidths: copyWidths(v.columnWidths),
            hiddenFields: copyIds(v.hiddenFields),
            fieldOrder: copyIds(v.fieldOrder),
            sorts: copySorts(v.sorts),
            groups: copySorts(v.groups), // lesson 48: group levels name fields like sorts do
            frozenColumns: v.frozenColumns,
            headerHeight: v.headerHeight,
            autoSort: v.autoSort, // lesson 46b
            filters: copyFilters(v.filters) as Prisma.InputJsonValue, // lesson 47a
          })),
        });
        return tx.table.findUniqueOrThrow({ where: { id: table.id }, select: TABLE_WITH_VIEWS });
      });

      return { status: 201, body: copy };
    });
  }

  // DELETE /api/tables/:id: soft delete (lesson 29b). The row, its fields and records stay; deletedAt hides them.
  // The last table of a base can't go: 409 Conflict ("your request clashes with the current state").
  @TsRestHandler(contract.tables.remove)
  remove(@Req() req: Request) {
    return tsRestHandler(contract.tables.remove, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, name: true, baseId: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const left = await this.prisma.table.count({ where: { baseId: table.baseId, deletedAt: null } });
      if (left <= 1) return { status: 409, body: { message: 'A base needs at least one table' } };

      await this.prisma.table.update({ where: { id: table.id }, data: { deletedAt: new Date() } });
      return { status: 200, body: { id: table.id, name: table.name } };
    });
  }
}