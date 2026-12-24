import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import type { Field, Prisma } from '@prisma/client';
import { FieldSummary, cleanCells, contract } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';

// jsonb can hold any JSON (a number, an array...). Cells must be an object, so anything else becomes {}.
function toObject(value: Prisma.JsonValue): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// Database row → the contract's FieldSummary, checked by its zod schema (lesson 27): the type must be known and
// the options must fit it (defaults fill in what's missing, so lesson 26's {} options are fine).
// A row that still doesn't fit shows as a plain text field instead of breaking the whole table.
function toFieldSummary(field: Field): FieldSummary {
  const { id, name, isPrimary } = field;
  const parsed = FieldSummary.safeParse({ id, name, isPrimary, type: field.type, options: field.options });
  return parsed.success ? parsed.data : { id, name, isPrimary, type: 'singleLineText', options: {} };
}

// /api/tables/* routes. A table is visible only if its base is in one of the user's workspaces and not in the
// trash: the same owner-in-the-WHERE rule as the base routes, one relation further away (table → base → workspace).
@Controller()
export class TablesController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // The WHERE that says "this table, if this user may see it"
  private ownedTable(id: string, userId: string): Prisma.TableWhereInput {
    return { id, base: { deletedAt: null, workspace: { ownerId: userId } } };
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

  // GET /api/tables/:id/records: every record in row order (lesson 33 adds paging for big tables)
  @TsRestHandler(contract.tables.records)
  records(@Req() req: Request) {
    return tsRestHandler(contract.tables.records, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // The fields come along: cleanCells needs them to check every cell against its column's type
      const table = await this.prisma.table.findFirst({
        where: this.ownedTable(params.id, user.id),
        select: { id: true, fields: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };
      const fields = table.fields.map(toFieldSummary);

      const records = await this.prisma.record.findMany({
        where: { tableId: table.id },
        orderBy: { position: 'asc' },
        select: { id: true, cells: true, createdAt: true },
      });
      return {
        status: 200,
        body: records.map((r) => ({
          id: r.id,
          cells: cleanCells(fields, toObject(r.cells)), // wrong-type or orphaned values never leave the API
          createdAt: r.createdAt.toISOString(),
        })),
      };
    });
  }
}