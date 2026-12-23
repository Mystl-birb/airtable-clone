import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export const SESSION_COOKIE = 'session';
const SESSION_DAYS = 30;

// Creates logins ("sessions"). The browser keeps a random token in an httpOnly cookie; the database keeps only
// the token's SHA-256 hash. Lesson 17 (me / logout) reads and deletes them; 14b's password sign-up reuses start().
@Injectable()
export class SessionService {
  constructor(private prisma: PrismaService) {}

  /** Start a session for this user and put its cookie on the response. */
  async start(userId: string, res: Response) {
    const token = randomBytes(32).toString('base64url'); // 256 random bits: impossible to guess
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
    res.cookie(SESSION_COOKIE, token, cookieOptions(expiresAt));
  }
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions(expires: Date): CookieOptions {
  return {
    httpOnly: true, // page JavaScript can't read it, so an XSS bug can't steal the login
    sameSite: 'lax', // not sent on cross-site POSTs (basic CSRF protection)
    secure: process.env.NODE_ENV === 'production', // https only once deployed; plain http works on localhost
    path: '/',
    expires,
  };
}
