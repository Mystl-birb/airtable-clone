import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import { randomInt } from 'node:crypto';
import type { Base } from '@prisma/client';
import { BASE_COLORS, contract, type BaseColor, type BaseSummary } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';
import { defaultTable } from '../tables/default-table';

// The database stores the colour as plain text; anything unexpected falls back to grey instead of breaking the page
function toBaseColor(value: string): BaseColor {
  return (BASE_COLORS as readonly string[]).includes(value) ? (value as BaseColor) : 'grayDusty';
}

// What every base query loads next to the base: its workspace name, and THIS user's star
// (the StarredBase rows filtered to one user: 0 rows = not starred, 1 row = starred).
function summaryInclude(userId: string) {
  return {
    workspace: { select: { id: true, name: true } },
    starredBy: { where: { userId }, select: { createdAt: true } },
  } as const;
}

type BaseWithExtras = Base & { workspace: { id: string; name: string }; starredBy: { createdAt: Date }[] };

// Database row (+ extras) → the shape the contract promises. Used by every route.
function toSummary(base: BaseWithExtras): BaseSummary {
  return {
    id: base.id,
    name: base.name,
    color: toBaseColor(base.color),
    lastOpenedAt: base.lastOpenedAt.toISOString(),
    starredAt: base.starredBy[0]?.createdAt.toISOString() ?? null,
    workspace: base.workspace,
  };
}

// "untit ba" → "untit:* & ba:*" (a to_tsquery string): every typed word must be the START of a word in the name
// (":*" = prefix match, "&" = AND). Only letters and digits are kept, so characters that mean something to
// to_tsquery (& | ! ( ) : * ') can never break the query. Lowercase like the 'simple' config. Max 10 words.
function toPrefixQuery(q: string): string {
  const words = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 10);
  return words.map((w) => `${w}:*`).join(' & ');
}

// /api/bases/* routes. A base in the trash has deletedAt set (lesson 24): every route except restore
// only sees bases with deletedAt: null, so a trashed base is gone from Home, can't be renamed or starred.
@Controller()
export class BasesController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // GET /api/bases: the bases in the user's own workspaces, newest "opened" first
  @TsRestHandler(contract.bases.list)
  list(@Req() req: Request) {
    return tsRestHandler(contract.bases.list, async () => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const bases = await this.prisma.base.findMany({
        // only this user's workspaces (filter through the relation), and not in the trash
        where: { deletedAt: null, workspace: { ownerId: user.id } },
        orderBy: { lastOpenedAt: 'desc' },
        include: summaryInclude(user.id), // one query: JOINs the workspace name and this user's star
      });
      return { status: 200, body: bases.map(toSummary) };
    });
  }

  // POST /api/bases: "Build an app on your own" → a new "Untitled Base" with a random colour
  @TsRestHandler(contract.bases.create)
  create(@Req() req: Request) {
    return tsRestHandler(contract.bases.create, async () => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // airtable.com gives every account "My First Workspace". Ours is made the first time it's needed,
      // so sign-up, login and Google don't each have to remember to create one.
      const workspace =
        (await this.prisma.workspace.findFirst({ where: { ownerId: user.id }, orderBy: { createdAt: 'asc' } })) ??
        (await this.prisma.workspace.create({ data: { name: 'My First Workspace', ownerId: user.id } }));

      const base = await this.prisma.base.create({
        data: {
          name: 'Untitled Base',
          color: BASE_COLORS[randomInt(BASE_COLORS.length)], // randomInt(10) = 0..9
          workspaceId: workspace.id,
          // lastOpenedAt defaults to now(), so the new base is first on Home
          tables: { create: defaultTable() }, // lesson 26: "Table 1" with 6 fields and 3 empty records
        },
        include: summaryInclude(user.id),
      });
      return { status: 201, body: toSummary(base) };
    });
  }

  // PATCH /api/bases/:id { name }: rename one of the user's bases
  @TsRestHandler(contract.bases.rename)
  rename(@Req() req: Request) {
    return tsRestHandler(contract.bases.rename, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // The owner check is part of the WHERE: another user's base id matches 0 rows, so nobody can rename
      // a base they don't own, and they can't even tell whether that id exists (both give 404).
      const { count } = await this.prisma.base.updateMany({
        where: { id: params.id, deletedAt: null, workspace: { ownerId: user.id } },
        data: { name: body.name.trim() }, // zod already trimmed it; trimming again costs nothing
      });
      if (count === 0) return { status: 404, body: { message: 'Base not found' } };

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: summaryInclude(user.id) });
      return { status: 200, body: toSummary(base) };
    });
  }

  // PUT /api/bases/:id/star { starred }: add or remove this user's star
  @TsRestHandler(contract.bases.star)
  star(@Req() req: Request) {
    return tsRestHandler(contract.bases.star, async ({ params, body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // Only bases in your own workspaces (same 404 rule as rename)
      const owned = await this.prisma.base.findFirst({
        where: { id: params.id, deletedAt: null, workspace: { ownerId: user.id } },
        select: { id: true },
      });
      if (!owned) return { status: 404, body: { message: 'Base not found' } };

      if (body.starred) {
        // upsert = insert, or do nothing if the row is already there: starring twice still gives one star
        await this.prisma.starredBase.upsert({
          where: { userId_baseId: { userId: user.id, baseId: params.id } }, // the @@id([userId, baseId]) key
          create: { userId: user.id, baseId: params.id },
          update: {},
        });
      } else {
        // deleteMany doesn't fail when there is nothing to delete: unstarring twice is fine too
        await this.prisma.starredBase.deleteMany({ where: { userId: user.id, baseId: params.id } });
      }

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: summaryInclude(user.id) });
      return { status: 200, body: toSummary(base) };
    });
  }

    // GET /api/bases/trash: the Trash dialog's list (only bases WITH a deletedAt), newest deletion first
  @TsRestHandler(contract.bases.trash)
  trash(@Req() req: Request) {
    return tsRestHandler(contract.bases.trash, async () => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // airtable.com's empty Trash says "Nothing has been deleted in the past seven days.": only the last 7 days
      // are listed (older rows stay in the database; restore still works on them by id).
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const bases = await this.prisma.base.findMany({
        // gte = "greater than or equal": deleted at or after that moment (and therefore not null)
        where: { deletedAt: { gte: sevenDaysAgo }, workspace: { ownerId: user.id } },
        orderBy: { deletedAt: 'desc' },
        select: { id: true, name: true, deletedAt: true }, // select = only these columns (no JOINs needed here)
      });
      return {
        status: 200,
        // deletedAt is typed Date | null, but the WHERE above only lets rows with a date through, so `!` is safe
        body: bases.map((b) => ({ id: b.id, name: b.name, deletedAt: b.deletedAt!.toISOString() })),
      };
    });
  }

    // GET /api/bases/search?q=untit: the top-bar search (lesson 25), Postgres full-text search.
  // Base."searchVector" is a generated tsvector column with a GIN index (migration 20261224160000).
  @TsRestHandler(contract.bases.search)
  search(@Req() req: Request) {
    return tsRestHandler(contract.bases.search, async ({ query }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const tsQuery = toPrefixQuery(query.q);
      if (!tsQuery) return { status: 200, body: [] }; // only punctuation typed: nothing can match

      // Prisma's query builder has no full-text operators, so this one query is raw SQL. $queryRaw with a
      // tagged template sends ${...} as PARAMETERS ($1, $2), never pasted into the SQL text: no SQL injection.
      // Step 1: which bases match, best first (ts_rank), ties broken by "opened most recently".
      const hits = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT b."id"
        FROM "Base" b
        JOIN "Workspace" w ON w."id" = b."workspaceId"
        WHERE w."ownerId" = ${user.id}
          AND b."deletedAt" IS NULL
          AND b."searchVector" @@ to_tsquery('simple', ${tsQuery})
        ORDER BY ts_rank(b."searchVector", to_tsquery('simple', ${tsQuery})) DESC, b."lastOpenedAt" DESC
        LIMIT 20`;
      if (hits.length === 0) return { status: 200, body: [] };

      // Step 2: load those bases the normal way (workspace name + this user's star), then put them back in
      // the rank order: findMany with "id IN (...)" returns rows in any order.
      const ids = hits.map((h) => h.id);
      const bases = await this.prisma.base.findMany({ where: { id: { in: ids } }, include: summaryInclude(user.id) });
      bases.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      return { status: 200, body: bases.map(toSummary) };
    });
  }
  // DELETE /api/bases/:id: move a base to the trash ("soft delete": set deletedAt, keep the row)
  @TsRestHandler(contract.bases.remove)
  remove(@Req() req: Request) {
    return tsRestHandler(contract.bases.remove, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // Same owner-in-the-WHERE trick as rename. deletedAt: null = only a base that is not already in the trash.
      const { count } = await this.prisma.base.updateMany({
        where: { id: params.id, deletedAt: null, workspace: { ownerId: user.id } },
        data: { deletedAt: new Date() },
      });
      if (count === 0) return { status: 404, body: { message: 'Base not found' } };

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: summaryInclude(user.id) });
      return { status: 200, body: toSummary(base) };
    });
  }

  // POST /api/bases/:id/restore: take a base out of the trash (the toast's UNDO; the Trash dialog in lesson 24b)
  @TsRestHandler(contract.bases.restore)
  restore(@Req() req: Request) {
    return tsRestHandler(contract.bases.restore, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // { not: null } = only a base that IS in the trash
      const { count } = await this.prisma.base.updateMany({
        where: { id: params.id, deletedAt: { not: null }, workspace: { ownerId: user.id } },
        data: { deletedAt: null },
      });
      if (count === 0) return { status: 404, body: { message: 'Base not found' } };

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: summaryInclude(user.id) });
      return { status: 200, body: toSummary(base) };
    });
  }


  // POST /api/bases/:id/open: the base page calls this once when it opens (lesson 28) → "Opened just now" on Home
  @TsRestHandler(contract.bases.open)
  open(@Req() req: Request) {
    return tsRestHandler(contract.bases.open, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      // Same owner-in-the-WHERE trick as rename: someone else's base matches 0 rows → 404
      const { count } = await this.prisma.base.updateMany({
        where: { id: params.id, deletedAt: null, workspace: { ownerId: user.id } },
        data: { lastOpenedAt: new Date() },
      });
      if (count === 0) return { status: 404, body: { message: 'Base not found' } };

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: summaryInclude(user.id) });
      return { status: 200, body: toSummary(base) };
    });
  }
  // GET /api/bases/:id: the base page (lesson 28) = the base + its tables in tab order.
  // KEEP THIS THE LAST ROUTE IN THE CLASS: Nest registers routes in the order the methods are written, and
  // Express takes the first match. Above trash and search, GET /bases/trash would match /bases/:id with
  // id = "trash" (→ 404 "Base not found").
  @TsRestHandler(contract.bases.get)
  get(@Req() req: Request) {
    return tsRestHandler(contract.bases.get, async ({ params }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };

      const base = await this.prisma.base.findFirst({
        where: { id: params.id, deletedAt: null, workspace: { ownerId: user.id } },
        include: {
          ...summaryInclude(user.id),
          // deleted tables (lesson 29b) leave the tab bar
          tables: {
            where: { deletedAt: null },
            orderBy: { position: 'asc' },
            // lesson 30b: each tab's views, for the view sidebar
            select: { id: true, name: true, views: { orderBy: { position: 'asc' }, select: { id: true, name: true, type: true } } },
          },
        },
      });
      if (!base) return { status: 404, body: { message: 'Base not found' } };

      return { status: 200, body: { ...toSummary(base), tables: base.tables } };
    });
  }
}