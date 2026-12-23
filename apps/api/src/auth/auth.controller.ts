import { Controller, Res } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Response } from 'express';
import { contract } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';

// /api/auth/* routes, as described in the contract.
@Controller()
export class AuthController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // POST /api/auth/dev-login: local development only. Logs in as any email without a password,
  // creating the user the first time. Off unless apps/api/.env has DEV_LOGIN=true (Railway has no .env file).
  // passthrough: true = we only add a cookie to Nest's response; ts-rest still sends the body.
  @TsRestHandler(contract.auth.devLogin)
  devLogin(@Res({ passthrough: true }) res: Response) {
    return tsRestHandler(contract.auth.devLogin, async ({ body }) => {
      if (process.env.DEV_LOGIN !== 'true') {
        return { status: 404, body: { message: 'Not found' } }; // pretend the route doesn't exist
      }
      const user = await this.prisma.user.upsert({
        where: { email: body.email },
        update: {},
        create: { email: body.email, name: body.email.split('@')[0] }, // "ada@x.com" → name "ada"
      });
      await this.sessions.start(user.id, res);
      return { status: 200, body: { id: user.id, email: user.email, name: user.name } };
    });
  }
}
