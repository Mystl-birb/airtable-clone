import { Controller, Res } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Response } from 'express';
import { contract } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';
import { Prisma } from '@prisma/client';
import { hashPassword } from './password';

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
    // POST /api/auth/signup: create the user with a hashed password, then log them in.
  // ts-rest has already checked the body against the contract's zod schema (bad input → 400 automatically).
  @TsRestHandler(contract.auth.signup)
  signup(@Res({ passthrough: true }) res: Response) {
    return tsRestHandler(contract.auth.signup, async ({ body }) => {
      const passwordHash = await hashPassword(body.password);
      try {
        const user = await this.prisma.user.create({
          data: { email: body.email, name: body.name, passwordHash },
        });
        await this.sessions.start(user.id, res);
        return { status: 201, body: { id: user.id, email: user.email, name: user.name } };
      } catch (e) {
        // P2002 = a @unique column clashed: this email is already in User. We let the database decide, so
        // two sign-ups at the same moment can't both win (a "check first, then create" could).
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          return { status: 409, body: { message: 'An account with this email already exists.' } };
        }
        throw e; // anything else is a real bug → 500
      }
    });
  }
}
