import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { contract, type ColumnWidths } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';

// /api/.../views routes (lesson 30b): the view sidebar's Create, Rename, Duplicate and Delete.
// A view is visible only if its table is (not deleted, base not in the trash, base in one of the user's
// workspaces): the owner-in-the-WHERE rule once more, one relation further away (view → table → base → workspace).
@Controller()
export class ViewsController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // "this table, if this user may see it" (same as TablesController.ownedTable)
  private ownedTable(userId: string): Prisma.TableWhereInput {
    return { deletedAt: null, base: { deletedAt: null, workspace: { ownerId: userId } } };
  }

  // "this view, if this user may see it"
  private ownedView(id: string, userId: string): Prisma.ViewWhereInput {
    return { id, table: this.ownedTable(userId) };
  }

  // A view's columnWidths as the contract wants it: { fieldId: whole px }. The column always holds an object (its
  // default is {}), but JSON from the database is typed loosely, so anything else is dropped here.
  private toWidths(json: Prisma.JsonValue): ColumnWidths {
    if (!json || typeof json !== 'object' || Array.isArray(json)) return {};
    const widths: ColumnWidths = {};
    for (const [fieldId, width] of Object.entries(json)) {
      if (typeof width === 'number') widths[fieldId] = Math.round(width);
    }
    return widths;
  }

  // The next free sidebar position in a table: one after the last (0 for a table without views)
  private async nextPosition(tableId: string) {
    const last = await this.prisma.view.aggregate({ where: { tableId }, _max: { position: true } });
    return (last._max.position ?? -1) + 1;
  }

  // POST /api/tables/:tableId/views: a new grid view at the end of the sidebar, with the dialog's name
  @TsRestHandler(contract.views.create)
  create(@Req() req: Request) {
    return tsRestHandler(contract.views.create, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const table = await this.prisma.table.findFirst({
        where: { id: params.tableId, ...this.ownedTable(user.id) },
        select: { id: true },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      const view = await this.prisma.view.create({
        data: { tableId: table.id, name: body.name, position: await this.nextPosition(table.id) },
        select: { id: true, name: true },
      });
      return { status: 201, body: view };
    });
  }

  // PATCH /api/views/:id: rename. updateMany with the owner check in the WHERE: count 0 = not the user's view
  // (or no such view), answered with the same 404. The zod schema already trimmed the name.
  @TsRestHandler(contract.views.rename)
  rename(@Req() req: Request) {
    return tsRestHandler(contract.views.rename, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const { count } = await this.prisma.view.updateMany({
        where: this.ownedView(params.id, user.id),
        data: { name: body.name },
      });
      if (count === 0) return { status: 404, body: { message: 'View not found' } };

      const view = await this.prisma.view.findUniqueOrThrow({
        where: { id: params.id },
        select: { id: true, name: true },
      });
      return { status: 200, body: view };
    });
  }

  // POST /api/views/:id/duplicate: "{name} copy" at the end of the sidebar. A view's settings are copied with it:
  // its column widths (lesson 37); later lessons add its filters and sorts.
  @TsRestHandler(contract.views.duplicate)
  duplicate(@Req() req: Request) {
    return tsRestHandler(contract.views.duplicate, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const source = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { tableId: true, name: true, type: true, columnWidths: true },
      });
      if (!source) return { status: 404, body: { message: 'View not found' } };

      const copy = await this.prisma.view.create({
        data: {
          tableId: source.tableId,
          name: `${source.name} copy`,
          type: source.type,
          columnWidths: source.columnWidths as Prisma.InputJsonValue, // lesson 37: same widths as the original
          position: await this.nextPosition(source.tableId),
        },
        select: { id: true, name: true },
      });
      return { status: 201, body: copy };
    });
  }

  // DELETE /api/views/:id: the row is really removed (views have no trash). The last view of a table can't go:
  // 409 Conflict, like the last table of a base.
  @TsRestHandler(contract.views.remove)
  remove(@Req() req: Request) {
    return tsRestHandler(contract.views.remove, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, name: true, tableId: true },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };

      const left = await this.prisma.view.count({ where: { tableId: view.tableId } });
      if (left <= 1) return { status: 409, body: { message: 'A table needs at least one view' } };

      await this.prisma.view.delete({ where: { id: view.id } });
      return { status: 200, body: { id: view.id, name: view.name } };
    });
  }

  // GET /api/views/:id/column-widths (lesson 37): what the grid needs to draw its columns at their saved widths
  @TsRestHandler(contract.views.columnWidths)
  columnWidths(@Req() req: Request) {
    return tsRestHandler(contract.views.columnWidths, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { columnWidths: true },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      return { status: 200, body: { columnWidths: this.toWidths(view.columnWidths) } };
    });
  }

  // POST /api/views/:id/resize-column (lesson 37): one column's width, saved when the drag ends. The width was
  // already checked by the contract (61-2000); the field must be one of the view's table's fields.
  // ONE statement that merges the key into the jsonb, like a cell edit (lesson 35): resizing two columns quickly
  // can't put the first width back. Python comparison: widths.update({field_id: width}), done by Postgres.
  @TsRestHandler(contract.views.resizeColumn)
  resizeColumn(@Req() req: Request) {
    return tsRestHandler(contract.views.resizeColumn, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, tableId: true },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const field = await this.prisma.field.findFirst({
        where: { id: body.fieldId, tableId: view.tableId },
        select: { id: true },
      });
      if (!field) return { status: 404, body: { message: 'Field not found' } };

      const [row] = await this.prisma.$queryRaw<{ columnWidths: Prisma.JsonValue }[]>`
        UPDATE "View"
           SET "columnWidths" = "columnWidths" || jsonb_build_object(${field.id}::text, ${body.width}::int)
         WHERE id = ${view.id}
     RETURNING "columnWidths"`;
      return { status: 200, body: { columnWidths: this.toWidths(row.columnWidths) } };
    });
  }
}