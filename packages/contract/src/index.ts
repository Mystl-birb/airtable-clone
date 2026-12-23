import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();

// Every API route lives here: the API implements it, the web app calls it, both type-checked.
// Paths have no /api: NestJS adds that (setGlobalPrefix) and the web client uses baseUrl '/api'.
export const contract = c.router({
  health: {
    check: {
      method: 'GET',
      path: '/health',
      responses: {
        200: z.object({ ok: z.boolean(), users: z.number() }),
      },
      summary: 'Is the API up and can it reach the database?',
    },
  },
  auth: {
    // Local development only: log in as any email, no password (the user is created on first use).
    // The API answers 404 unless DEV_LOGIN=true is in apps/api/.env, so it can never work on Railway.
    devLogin: {
      method: 'POST',
      path: '/auth/dev-login',
      body: z.object({ email: z.string().trim().toLowerCase().email() }),
      responses: {
        200: z.object({ id: z.string(), email: z.string(), name: z.string() }),
        404: z.object({ message: z.string() }),
      },
      summary: 'Dev login: start a session for any email (sets the session cookie)',
    },
  },
});