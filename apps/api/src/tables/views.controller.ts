import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { contract } from '@airtable/contract';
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

  // POST /api/views/:id/duplicate: "{name} copy" at the end of the sidebar. A view has no settings of its own
  // yet, so copying it = a new row with the new name (lesson 31+ will copy its filters and sorts too).
  @TsRestHandler(contract.views.duplicate)
  duplicate(@Req() req: Request) {
    return tsRestHandler(contract.views.duplicate, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const source = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { tableId: true, name: true, type: true },
      });
      if (!source) return { status: 404, body: { message: 'View not found' } };

      const copy = await this.prisma.view.create({
        data: {
          tableId: source.tableId,
          name: `${source.name} copy`,
          type: source.type,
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
}