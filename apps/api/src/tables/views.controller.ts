import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import type { Prisma } from '@prisma/client';
import { ensureSortIndexes, sortOrderSql } from './sort-sql';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';
import {
  contract,
  GROUP_MAX,
  orderFields,
  sortParam,
  ViewSorts,
  type ColumnWidths,
  type SortSpec,
  type ViewColumns,
  NO_FILTERS, 
  ViewFilters, 
  type FieldSummary,
  cleanFilters,
  filterTreeError,
} from '@airtable/contract';
import { toFieldSummary } from './tables.controller';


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

  // Lesson 45: a jsonb list of ids as string[] (anything that isn't a string is dropped)
  private toIds(json: Prisma.JsonValue): string[] {
    return Array.isArray(json) ? json.filter((id): id is string => typeof id === 'string') : [];
  }

  // Lesson 45: what the web gets back: only ids of fields that still exist (a deleted field's id stays in the jsonb
  // until the next change, like its cells: restoring the field brings its place back too)
  private toColumns(
    view: { hiddenFields: Prisma.JsonValue; fieldOrder: Prisma.JsonValue; frozenColumns: number },
    fieldIds: Set<string>,
  ): ViewColumns {
    const keep = (ids: string[]) => ids.filter((id) => fieldIds.has(id));
    return {
      hiddenFieldIds: keep(this.toIds(view.hiddenFields)),
      fieldOrder: keep(this.toIds(view.fieldOrder)),
      frozenColumns: view.frozenColumns, // lesson 46c
    };
  }

  // Lesson 45: a view the user may see, with its table's fields (id + isPrimary, table order)
  private async viewWithFields(id: string, userId: string) {
    return this.prisma.view.findFirst({
      where: this.ownedView(id, userId),
      select: {
        id: true,
        hiddenFields: true,
        fieldOrder: true,
        frozenColumns: true,
        table: { select: { fields: { orderBy: { position: 'asc' }, select: { id: true, isPrimary: true } } } },
      },
    });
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
        select: { id: true, fields: { orderBy: { position: 'asc' }, select: { id: true, isPrimary: true } } },
      });
      if (!table) return { status: 404, body: { message: 'Table not found' } };

      // Lesson 51: a new List view shows the primary field + the first other one; the rest start hidden (seen on
      // airtable.com: a new list showed name + Notes, its record window "Show 9 hidden fields")
      const others = table.fields.filter((f) => !f.isPrimary);
      const hiddenFields = body.type === 'list' ? others.slice(1).map((f) => f.id) : [];
      const view = await this.prisma.view.create({
        data: {
          tableId: table.id,
          name: body.name,
          type: body.type,
          hiddenFields,
          position: await this.nextPosition(table.id),
        },
        select: { id: true, name: true, type: true },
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
        select: { id: true, name: true, type: true },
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
        select: {
          tableId: true,
          name: true,
          type: true,
          columnWidths: true,
          hiddenFields: true,
          fieldOrder: true,
          frozenColumns: true,
          headerHeight: true,
          sorts: true,
          autoSort: true,
          filters: true,
          groups: true,
        },
      });
      if (!source) return { status: 404, body: { message: 'View not found' } };

      const copy = await this.prisma.view.create({
        data: {
          tableId: source.tableId,
          name: `${source.name} copy`,
          type: source.type,
          columnWidths: source.columnWidths as Prisma.InputJsonValue, // lesson 37: same widths as the original
          hiddenFields: source.hiddenFields as Prisma.InputJsonValue, // lesson 45: same hidden fields + order
          fieldOrder: source.fieldOrder as Prisma.InputJsonValue,
          position: await this.nextPosition(source.tableId),
          frozenColumns: source.frozenColumns,
          headerHeight: source.headerHeight,
          sorts: source.sorts as Prisma.InputJsonValue, // lesson 46b: same sorts (46a forgot them here)
          autoSort: source.autoSort,
          filters: source.filters as Prisma.InputJsonValue, // lesson 47a
          groups: source.groups as Prisma.InputJsonValue, // lesson 48
        },
        select: { id: true, name: true, type: true },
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
        select: { id: true, name: true, type: true, tableId: true },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };

      const left = await this.prisma.view.count({ where: { tableId: view.tableId } });
      if (left <= 1) return { status: 409, body: { message: 'A table needs at least one view' } };

      await this.prisma.view.delete({ where: { id: view.id } });
      return { status: 200, body: { id: view.id, name: view.name, type: view.type } };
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
        select: { columnWidths: true, headerHeight: true },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      return {
        status: 200,
        body: { columnWidths: this.toWidths(view.columnWidths), headerHeight: view.headerHeight },
      };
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

  // POST /api/views/:id/resize-header: the header row's height, saved when the drag ends (the contract checked
  // 32-160). One height for the whole row, like airtable.com.
  @TsRestHandler(contract.views.resizeHeader)
  resizeHeader(@Req() req: Request) {
    return tsRestHandler(contract.views.resizeHeader, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const { count } = await this.prisma.view.updateMany({
        where: this.ownedView(params.id, user.id),
        data: { headerHeight: body.height },
      });
      if (count === 0) return { status: 404, body: { message: 'View not found' } };
      return { status: 200, body: { headerHeight: body.height } };
    });
  }
  // GET /api/views/:id/columns (lesson 45): the hidden fields and the field order, for the grid and the toolbar
  @TsRestHandler(contract.views.columns)
  columns(@Req() req: Request) {
    return tsRestHandler(contract.views.columns, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.viewWithFields(params.id, user.id);
      if (!view) return { status: 404, body: { message: 'View not found' } };
      return { status: 200, body: this.toColumns(view, new Set(view.table.fields.map((f) => f.id))) };
    });
  }

  // POST /api/views/:id/show-or-hide (lesson 45): hide (hidden: true) or show a list of fields. The new list is
  // worked out here and saved whole: the old list (still existing fields only) minus / plus these ids.
  // Python comparison: hidden = (hidden | ids) if hide else (hidden - ids), with the list's order kept.
  @TsRestHandler(contract.views.showOrHide)
  showOrHide(@Req() req: Request) {
    return tsRestHandler(contract.views.showOrHide, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.viewWithFields(params.id, user.id);
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const fields = new Map(view.table.fields.map((f) => [f.id, f]));
      if (body.fieldIds.some((id) => !fields.has(id))) return { status: 400, body: { message: 'Unknown field' } };
      if (body.fieldIds.some((id) => fields.get(id)?.isPrimary)) {
        return { status: 400, body: { message: 'The primary field cannot be hidden' } };
      }

      const now = this.toColumns(view, new Set(fields.keys()));
      const ids = new Set(body.fieldIds);
      const hiddenFieldIds = body.hidden
        ? [...now.hiddenFieldIds, ...body.fieldIds.filter((id) => !now.hiddenFieldIds.includes(id))]
        : now.hiddenFieldIds.filter((id) => !ids.has(id));
      await this.prisma.view.update({ where: { id: view.id }, data: { hiddenFields: [...new Set(hiddenFieldIds)] } });
      return { status: 200, body: { ...now, hiddenFieldIds: [...new Set(hiddenFieldIds)] } };
    });
  }

  // POST /api/views/:id/move-field (lesson 45): the field goes to `index` among the non-primary fields. The full
  // order (orderFields: saved order + newer fields) is saved, so later fields keep their places too.
  // Python comparison: order.remove(field_id); order.insert(index, field_id).
  @TsRestHandler(contract.views.moveField)
  moveField(@Req() req: Request) {
    return tsRestHandler(contract.views.moveField, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.viewWithFields(params.id, user.id);
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const field = view.table.fields.find((f) => f.id === body.fieldId);
      if (!field) return { status: 400, body: { message: 'Unknown field' } };
      if (field.isPrimary) return { status: 400, body: { message: 'The primary field is always first' } };

      const now: ViewColumns = this.toColumns(view, new Set(view.table.fields.map((f) => f.id)));
      const order = orderFields(view.table.fields, now.fieldOrder)
        .filter((f) => !f.isPrimary)
        .map((f) => f.id)
        .filter((id) => id !== field.id);
      order.splice(Math.min(body.index, order.length), 0, field.id);
      await this.prisma.view.update({ where: { id: view.id }, data: { fieldOrder: order } });
      return { status: 200, body: { ...now, fieldOrder: order } };
    });
  }
  // Lesson 46: a view's sorts as the contract wants them: only well-formed ones, of fields that still exist
  // (a deleted field's sort stays in the jsonb, like its hidden/order entries; restoring the field brings it back)
  private toSorts(json: Prisma.JsonValue, fieldIds: Set<string>): SortSpec[] {
    const parsed = ViewSorts.safeParse(json);
    return parsed.success ? parsed.data.filter((s) => fieldIds.has(s.fieldId)) : [];
  }

  // Lesson 47a/47b: a view's filters as the popup wants them: old operators renamed, conditions whose field was
  // deleted or changed type left out (cleanFilters, in the contract)
  private toFilters(json: Prisma.JsonValue, fields: FieldSummary[]): ViewFilters {
    const parsed = ViewFilters.safeParse(json);
    return parsed.success ? cleanFilters(parsed.data, fields) : NO_FILTERS;
  }

  // GET /api/views/:id/filters
  @TsRestHandler(contract.views.filters)
  filters(@Req() req: Request) {
    return tsRestHandler(contract.views.filters, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { filters: true, table: { select: { fields: true } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      return { status: 200, body: this.toFilters(view.filters, view.table.fields.map(toFieldSummary)) };
    });
  }

  // POST /api/views/:id/filters: the whole list. Half-made conditions are fine (the popup keeps them); broken
  // ones are refused, so the WHERE never sees an operator a field doesn't have.
  @TsRestHandler(contract.views.applyFilters)
  applyFilters(@Req() req: Request) {
    return tsRestHandler(contract.views.applyFilters, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, table: { select: { fields: true } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };

      // lesson 47b: the whole tree, groups included (repeated ids, conditions that don't fit their field = 400)
      const error = filterTreeError(body.filters, view.table.fields.map(toFieldSummary));
      if (error) return { status: 400, body: { message: error } };      
      await this.prisma.view.update({
        where: { id: view.id },
        data: { filters: body.filters as Prisma.InputJsonValue },
      });
      return { status: 200, body: body.filters };
    });
  }

  // GET /api/views/:id/groups (lesson 48): the group levels, of fields that still exist (same rules as sorts)
  @TsRestHandler(contract.views.groups)
  groups(@Req() req: Request) {
    return tsRestHandler(contract.views.groups, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { groups: true, table: { select: { fields: { select: { id: true } } } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const groups = this.toSorts(view.groups, new Set(view.table.fields.map((f) => f.id))).slice(0, GROUP_MAX);
      return { status: 200, body: groups };
    });
  }

  // POST /api/views/:id/groups: the whole list (airtable.com: view/updateGroupLevels). Each level's field gets the
  // sort index (a group level is a sort), so the grouped pages and the GROUP BY are fast.
  @TsRestHandler(contract.views.applyGroups)
  applyGroups(@Req() req: Request) {
    return tsRestHandler(contract.views.applyGroups, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, table: { select: { fields: true } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const fields = view.table.fields.map(toFieldSummary);
      const ids = new Set(fields.map((f) => f.id));
      const seen = new Set<string>();
      for (const g of body.groups) {
        if (!ids.has(g.fieldId)) return { status: 400, body: { message: 'That field is not in this table' } };
        if (seen.has(g.fieldId)) return { status: 400, body: { message: 'A field can be grouped only once' } };
        seen.add(g.fieldId);
      }
      await this.prisma.view.update({ where: { id: view.id }, data: { groups: body.groups as Prisma.InputJsonValue } });
      await ensureSortIndexes(this.prisma, body.groups, fields);
      return { status: 200, body: body.groups };
    });
  }

  // GET /api/views/:id/sorts: the sorts + the auto-sort switch (lesson 46b)
  @TsRestHandler(contract.views.sorts)
  sorts(@Req() req: Request) {
    return tsRestHandler(contract.views.sorts, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { sorts: true, autoSort: true, table: { select: { fields: { select: { id: true } } } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      const sorts = this.toSorts(view.sorts, new Set(view.table.fields.map((f) => f.id)));
      return { status: 200, body: { sorts, autoSort: view.autoSort } };
    });
  }

  // POST /api/views/:id/sorts: save the whole list, then make sure each sorted field has its index (sort-sql.ts).
  // The index is built BEFORE answering, so the grid's next sorted pages are already fast.
  @TsRestHandler(contract.views.applySorts)
  applySorts(@Req() req: Request) {
    return tsRestHandler(contract.views.applySorts, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, autoSort: true, table: { select: { fields: true } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };

      const fields = view.table.fields.map(toFieldSummary);
      const ids = new Set(fields.map((f) => f.id));
      const seen = new Set<string>();
      for (const s of body.sorts) {
        if (!ids.has(s.fieldId)) return { status: 400, body: { message: 'That field is not in this table' } };
        if (seen.has(s.fieldId)) return { status: 400, body: { message: 'A field can be sorted only once' } };
        seen.add(s.fieldId);
      }
      await this.prisma.view.update({ where: { id: view.id }, data: { sorts: body.sorts as Prisma.InputJsonValue } });
      await ensureSortIndexes(this.prisma, body.sorts, fields);
      return { status: 200, body: { sorts: body.sorts, autoSort: view.autoSort } };
    });
  }

  // POST /api/views/:id/auto-sort (lesson 46b): the "Automatically sort records" switch. Off = the records API gets
  // no sort from this view any more (the web sends none), so rows stay in their own order and edits don't move them.
  @TsRestHandler(contract.views.autoSort)
  autoSort(@Req() req: Request) {
    return tsRestHandler(contract.views.autoSort, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { id: true, sorts: true, table: { select: { fields: { select: { id: true } } } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };
      await this.prisma.view.update({ where: { id: view.id }, data: { autoSort: body.on } });
      const sorts = this.toSorts(view.sorts, new Set(view.table.fields.map((f) => f.id)));
      return { status: 200, body: { sorts, autoSort: body.on } };
    });
  }

  // POST /api/views/:id/sort-once (lesson 46b): "Sort" with the switch off. The rows are put in the sort's order
  // ONCE by rewriting their positions, so the normal (unsorted) order now IS that order, and later edits don't
  // move rows. ONE statement: row_number() over the sort's ORDER BY gives every row its new place (0, 1, 2...).
  // Only rows whose place changes are written. Same advisory lock as add / generate rows, so no new row can take a
  // position meanwhile. Ours: airtable.com keeps a row order PER VIEW; ours is the table's, so the table's other
  // unsorted views see it too. Measured on the local DB (rolled back): 100k rows in ~8 s.
  @TsRestHandler(contract.views.sortOnce)
  sortOnce(@Req() req: Request) {
    return tsRestHandler(contract.views.sortOnce, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.prisma.view.findFirst({
        where: this.ownedView(params.id, user.id),
        select: { tableId: true, sorts: true, table: { select: { fields: true } } },
      });
      if (!view) return { status: 404, body: { message: 'View not found' } };

      const fields = view.table.fields.map(toFieldSummary);
      const sorts = this.toSorts(view.sorts, new Set(fields.map((f) => f.id)));
      const order = sortOrderSql(sortParam(sorts), fields); // the same ORDER BY as the sorted records pages
      if (!order) return { status: 400, body: { message: 'This view has no sort' } };

      const sorted = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${view.tableId}))`;
          return tx.$executeRaw`
            UPDATE "Record" AS r SET position = s.rn
            FROM (
              SELECT id, (row_number() OVER (ORDER BY ${order}) - 1)::int AS rn
              FROM "Record" WHERE "tableId" = ${view.tableId}
            ) AS s
            WHERE r.id = s.id AND r.position <> s.rn`;
        },
        { timeout: 120_000 },
      );
      return { status: 200, body: { sorted } };
    });
  }

  // POST /api/views/:id/freeze (lesson 46c): the divider's drop. The count is of the SHOWN columns in the view's order;
  // a count above the number of columns is kept as asked and the grid uses what exists.
  @TsRestHandler(contract.views.freeze)
  freeze(@Req() req: Request) {
    return tsRestHandler(contract.views.freeze, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const view = await this.viewWithFields(params.id, user.id);
      if (!view) return { status: 404, body: { message: 'View not found' } };
      await this.prisma.view.update({ where: { id: view.id }, data: { frozenColumns: body.count } });
      const fieldIds = new Set(view.table.fields.map((f) => f.id));
      return { status: 200, body: this.toColumns({ ...view, frozenColumns: body.count }, fieldIds) };
    });
  }
}