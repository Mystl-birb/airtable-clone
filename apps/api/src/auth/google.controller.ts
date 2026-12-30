import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';

const STATE_COOKIE = 'google_oauth_state';
const STATE_PATH = '/api/auth/google'; // only these two routes ever receive the cookie
const STATE_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax', // still sent when Google sends the browser back (a normal top-level GET)
  secure: process.env.NODE_ENV === 'production',
  path: STATE_PATH,
  maxAge: 10 * 60 * 1000, // 10 minutes to finish on Google's page
};

// "Continue with Google" (OAuth 2.0 authorization-code flow). These are page navigations with redirects, not
// JSON calls from React, so they're plain Nest routes instead of ts-rest contract routes.
@Controller('auth/google')
export class GoogleAuthController {
  // Keys come from apps/api/.env locally / the service's variables on Railway (loaded before Nest builds this class)
  private client = new OAuth2Client({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  });

  constructor(
    private prisma: PrismaService,
    private sessions: SessionService,
  ) {}

  // GET /api/auth/google: step 1. Make a random "state", remember it in a cookie, send the browser to Google.
  @Get()
  start(@Req() req: Request, @Res() res: Response) {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(503).send('Google login is not set up: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to apps/api/.env');
    }
    const state = randomBytes(32).toString('base64url');
    res.cookie(STATE_COOKIE, state, STATE_COOKIE_OPTIONS);
    const url = this.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'], // who you are + your email + name/picture; nothing else
      state,
      prompt: 'select_account', // always show the account chooser
      redirect_uri: redirectUri(req),
    });
    return res.redirect(url); // 302 to accounts.google.com
  }

  // GET /api/auth/google/callback?code=…&state=…: step 2. Google sends the browser back here.
  @Get('callback')
  async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
  ) {
    const expected: unknown = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { path: STATE_PATH }); // single use

    // No code = Cancel on Google's page (?error=access_denied). State mismatch = this login didn't start in this
    // browser (someone trying to log you in to *their* account): refuse.
    if (!code || !sameState(state, expected)) return res.redirect('/login');

    try {
      // Server → Google, with our client secret: swap the one-time code for tokens. The browser never sees them.
      const { tokens } = await this.client.getToken({ code, redirect_uri: redirectUri(req) });
      if (!tokens.id_token) return res.redirect('/login');
      // The ID token is a JWT signed by Google: check the signature, expiry, issuer and that it was made for US
      const ticket = await this.client.verifyIdToken({
        idToken: tokens.id_token,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const google = ticket.getPayload();
      if (!google?.email || !google.email_verified) return res.redirect('/login');

      const email = google.email.toLowerCase();
      // Already linked to Google? Use that user. Otherwise link by email (the user may have signed up with a
      // password or the dev login), or create a new one. `sub` is Google's permanent id for this person.
      const user =
        (await this.prisma.user.findUnique({ where: { googleId: google.sub } })) ??
        (await this.prisma.user.upsert({
          where: { email },
          update: { googleId: google.sub, avatarUrl: google.picture ?? null },
          create: {
            email,
            name: google.name ?? email.split('@')[0],
            googleId: google.sub,
            avatarUrl: google.picture ?? null,
          },
        }));

      await this.sessions.start(user.id, res);
      return res.redirect('/'); // relative: the browser stays on localhost:3000
    } catch (e) {
      // Log the message only: Google client errors carry the request, which includes our client secret
      console.error('Google login failed:', e instanceof Error ? e.message : e);
      return res.redirect('/login');
    }
  }
}

// Where Google sends the browser back: the SITE the login started on + /api/auth/google/callback, through the web
// app's /api proxy so the session cookie lands on that site. GOOGLE_REDIRECT_URI wins when set. Otherwise the site
// comes from the request: Next's proxy passes the browser's host as x-forwarded-host (the API itself is reached on
// an internal address), and Railway's edge says https in x-forwarded-proto. It used to default to localhost:3000,
// which sent Railway logins back to localhost. A made-up host can't be abused: Google only accepts redirect URIs
// listed in Google Cloud (so the Railway URL must be added there).
function redirectUri(req: Request) {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  const first = (h: string | string[] | undefined) => (Array.isArray(h) ? h[0] : h)?.split(',')[0].trim();
  const host = first(req.headers['x-forwarded-host']) || req.headers.host || 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const proto = first(req.headers['x-forwarded-proto']) || (local ? 'http' : 'https');
  return `${local ? 'http' : proto}://${host}/api/auth/google/callback`;
}

// Compare the state from the URL with the one in the cookie, in constant time.
function sameState(received: string | undefined, expected: unknown) {
  if (!received || typeof expected !== 'string') return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}