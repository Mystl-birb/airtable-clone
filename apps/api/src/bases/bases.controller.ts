import { Controller, Req } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request } from 'express';
import { BASE_COLORS, contract, type BaseColor } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_COOKIE, SessionService } from '../auth/session.service';

// The database stores the colour as plain text; anything unexpected falls back to grey instead of breaking the page
function toBaseColor(value: string): BaseColor {
  return (BASE_COLORS as readonly string[]).includes(value) ? (value as BaseColor) : 'grayDusty';
}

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
        include: { workspace: { select: { id: true, name: true } } }, // one query, JOINs the workspace name
      });

      return {
        status: 200,
        body: bases.map((b) => ({
          id: b.id,
          name: b.name,
          color: toBaseColor(b.color),
          lastOpenedAt: b.lastOpenedAt.toISOString(),
          workspace: b.workspace,
        })),
      };
    });
  }
}
