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
});