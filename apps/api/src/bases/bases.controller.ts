import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import { randomInt } from 'node:crypto';
import type { Base } from '@prisma/client';
import { BASE_COLORS, contract, type BaseColor, type BaseSummary } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';

// The database stores the colour as plain text; anything unexpected falls back to grey instead of breaking the page
function toBaseColor(value: string): BaseColor {
  return (BASE_COLORS as readonly string[]).includes(value) ? (value as BaseColor) : 'grayDusty';
}

// Database row (+ its workspace) → the shape the contract promises. Used by list, create and rename.
function toSummary(base: Base & { workspace: { id: string; name: string } }): BaseSummary {
  return {
    id: base.id,
    name: base.name,
    color: toBaseColor(base.color),
    lastOpenedAt: base.lastOpenedAt.toISOString(),
    workspace: base.workspace,
  };
}

const WITH_WORKSPACE = { workspace: { select: { id: true, name: true } } } as const;

// /api/bases/* routes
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
        where: { workspace: { ownerId: user.id } }, // filter through the relation: only this user's workspaces
        orderBy: { lastOpenedAt: 'desc' },
        include: WITH_WORKSPACE, // one query, JOINs the workspace name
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
        },
        include: WITH_WORKSPACE,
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
        where: { id: params.id, workspace: { ownerId: user.id } },
        data: { name: body.name.trim() }, // zod already trimmed it; trimming again costs nothing
      });
      if (count === 0) return { status: 404, body: { message: 'Base not found' } };

      const base = await this.prisma.base.findUniqueOrThrow({ where: { id: params.id }, include: WITH_WORKSPACE });
      return { status: 200, body: toSummary(base) };
    });
  }
}