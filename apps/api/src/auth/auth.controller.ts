import { Controller, Req, Res } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { contract } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword, verifyPassword } from './password';
import { SESSION_COOKIE, SessionService, hashToken } from './session.service';

// /api/auth/* routes, as described in the contract.
// passthrough: true = we only add a cookie to Nest's response; ts-rest still sends the body.
@Controller()
export class AuthController {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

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

  // POST /api/auth/login-lookup: login step 1. Like airtable.com, this tells anyone whether an email has an
  // account (that's what lets the page send newcomers to sign-up). select: only fetch the id, nothing else.
  @TsRestHandler(contract.auth.loginLookup)
  loginLookup() {
    return tsRestHandler(contract.auth.loginLookup, async ({ body }) => {
      const user = await this.prisma.user.findUnique({ where: { email: body.email }, select: { id: true } });
      return { status: 200, body: { hasAccount: user !== null } };
    });
  }

  // POST /api/auth/login: check the password, then start a session.
  @TsRestHandler(contract.auth.login)
  login(@Res({ passthrough: true }) res: Response) {
    return tsRestHandler(contract.auth.login, async ({ body }) => {
      const user = await this.prisma.user.findUnique({ where: { email: body.email } });
      // Dev-login and Google users have no password, so they can't log in this way
      const ok = user?.passwordHash ? await verifyPassword(body.password, user.passwordHash) : false;
      if (!user || !ok) {
        // One message for "no such user", "no password" and "wrong password": it doesn't say which
        return { status: 401, body: { message: 'Incorrect email or password.' } };
      }
      await this.sessions.start(user.id, res);
      return { status: 200, body: { id: user.id, email: user.email, name: user.name } };
    });
  }

  // POST /api/auth/dev-login: logs in as any email without a password, creating the user the first time. Off unless
  // DEV_LOGIN=true (apps/api/.env locally; a service variable on Railway, where the user turned it on 2026-12-30).
  // On the public site (NODE_ENV production) it refuses accounts that have a password or Google linked: without
  // that, anyone could type YOUR email and walk into your bases. Dev-login-only accounts stay open to anyone.
  @TsRestHandler(contract.auth.devLogin)
  devLogin(@Res({ passthrough: true }) res: Response) {
    return tsRestHandler(contract.auth.devLogin, async ({ body }) => {
      if (process.env.DEV_LOGIN !== 'true') {
        return { status: 404, body: { message: 'Not found' } }; // pretend the route doesn't exist
      }
      if (process.env.NODE_ENV === 'production') {
        const existing = await this.prisma.user.findUnique({ where: { email: body.email } });
        if (existing && (existing.passwordHash || existing.googleId)) {
          return { status: 403, body: { message: 'This account logs in with a password or Google' } };
        }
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

  // GET /api/auth/me: who owns this session cookie? req.cookies is filled by cookie-parser (main.ts).
  @TsRestHandler(contract.auth.me)
  me(@Req() req: Request) {
    return tsRestHandler(contract.auth.me, async () => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      return {
        status: 200,
        body: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl },
      };
    });
  }

  // POST /api/auth/logout: delete the session row and clear the cookie. Always 200, even when not logged in.
  @TsRestHandler(contract.auth.logout)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return tsRestHandler(contract.auth.logout, async () => {
      await this.sessions.end(req.cookies?.[SESSION_COOKIE], res);
      return { status: 200, body: { message: 'Logged out' } };
    });
  }
  // Lesson 19b: PATCH /api/auth/me/name. First + last joined into our one `name` column.
  @TsRestHandler(contract.auth.updateName)
  updateName(@Req() req: Request) {
    return tsRestHandler(contract.auth.updateName, async ({ body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      const name = [body.firstName, body.lastName].filter((part) => part !== '').join(' ');
      const saved = await this.prisma.user.update({ where: { id: user.id }, data: { name } });
      return { status: 200, body: { id: saved.id, email: saved.email, name: saved.name } };
    });
  }

  // Lesson 19b: PATCH /api/auth/me/email. No password, no verification mail (ours): the new email is saved at once.
  @TsRestHandler(contract.auth.updateEmail)
  updateEmail(@Req() req: Request) {
    return tsRestHandler(contract.auth.updateEmail, async ({ body }) => {
      const user = await this.sessions.currentUser(req.cookies?.[SESSION_COOKIE]);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      try {
        const saved = await this.prisma.user.update({ where: { id: user.id }, data: { email: body.email } });
        return { status: 200, body: { id: saved.id, email: saved.email, name: saved.name } };
      } catch (e) {
        // P2002 = the unique email column clashed: another account has it (same idea as signup)
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          return { status: 409, body: { message: 'Another account already uses this email.' } };
        }
        throw e;
      }
    });
  }

  // Lesson 19b: PATCH /api/auth/me/password. Saves the new hash and deletes every OTHER session of this user in the
  // same transaction: a stolen login elsewhere stops working, this browser stays logged in.
  @TsRestHandler(contract.auth.updatePassword)
  updatePassword(@Req() req: Request) {
    return tsRestHandler(contract.auth.updatePassword, async ({ body }) => {
      const token = req.cookies?.[SESSION_COOKIE];
      const user = await this.sessions.currentUser(token);
      if (!user) return { status: 401, body: { message: 'Not logged in' } };
      if (user.passwordHash && !(await verifyPassword(body.password, user.passwordHash))) {
        return { status: 400, body: { message: 'Your current password is incorrect.' } };
      }
      const passwordHash = await hashPassword(body.newPassword);
      await this.prisma.$transaction([
        this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
        this.prisma.session.deleteMany({ where: { userId: user.id, NOT: { tokenHash: hashToken(String(token)) } } }),
      ]);
      return { status: 200, body: { message: 'Password updated' } };
    });
  }
}