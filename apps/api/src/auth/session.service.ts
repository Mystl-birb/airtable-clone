import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export const SESSION_COOKIE = 'session';
const SESSION_DAYS = 30;

// Logins ("sessions"). The browser keeps a random token in an httpOnly cookie; the database keeps only
// the token's SHA-256 hash. start() = log in, currentUser() = who is this?, end() = log out.
@Injectable()
export class SessionService {
  constructor(private prisma: PrismaService) {}

  /** Start a session for this user and put its cookie on the response. */
  async start(userId: string, res: Response) {
    const token = randomBytes(32).toString('base64url'); // 256 random bits: impossible to guess
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), expires: expiresAt });
  }

  /** The user behind a cookie token, or null (no token, unknown token, or expired). */
  async currentUser(token: unknown) {
    if (typeof token !== 'string' || token === '') return null;
    // We look up the HASH: the database never sees the real token, so a leaked DB can't log anyone in
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true }, // one query: the session row + its user (a SQL JOIN)
    });
    if (!session || session.expiresAt < new Date()) return null;
    return session.user;
  }

  /** Log out: delete this session row (if any) and tell the browser to drop the cookie. */
  async end(token: unknown, res: Response) {
    if (typeof token === 'string' && token !== '') {
      // deleteMany, not delete: no error if the row is already gone (logging out twice is fine)
      await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    }
    // Same name + path + flags as when it was set, or the browser keeps the old cookie
    res.clearCookie(SESSION_COOKIE, cookieOptions());
  }
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions(): CookieOptions {
  return {
    httpOnly: true, // page JavaScript can't read it, so an XSS bug can't steal the login
    sameSite: 'lax', // not sent on cross-site POSTs (basic CSRF protection)
    secure: process.env.NODE_ENV === 'production', // https only once deployed; plain http works on localhost
    path: '/',
  };
}