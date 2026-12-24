import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();

// The user as the API sends it back: never the password hash.
const AuthUser = z.object({ id: z.string(), email: z.string(), name: z.string() });
const Message = z.object({ message: z.string() });

// Airtable's 10 base colours (its "Dusty" set). The web app turns each into a CSS class (.base-color--redDusty).
export const BASE_COLORS = [
  'blueDusty', 'cyanDusty', 'tealDusty', 'greenDusty', 'yellowDusty',
  'orangeDusty', 'redDusty', 'pinkDusty', 'purpleDusty', 'grayDusty',
] as const;
export type BaseColor = (typeof BASE_COLORS)[number];


// One base as the Home page needs it. Dates travel as ISO strings (JSON has no Date type).
// starredAt: when the logged-in user starred it, or null = not starred (the sidebar sorts by it).
const BaseSummary = z.object({
  id: z.string(),
  name: z.string(),
  color: z.enum(BASE_COLORS),
  lastOpenedAt: z.string(),
  starredAt: z.string().nullable(),
  workspace: z.object({ id: z.string(), name: z.string() }),
});
export type BaseSummary = z.infer<typeof BaseSummary>;

// One base in the Trash dialog: just what the list shows ("You deleted a base: {name}", "17 seconds ago").
const TrashedBase = z.object({ id: z.string(), name: z.string(), deletedAt: z.string() });
export type TrashedBase = z.infer<typeof TrashedBase>;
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
    // Step 1 of /login: does this email have an account? (airtable.com: POST /auth/getLoginTypeForEmail)
    // No account → the page sends you to sign-up, like airtable.com does.
    loginLookup: {
      method: 'POST',
      path: '/auth/login-lookup',
      body: z.object({ email: z.string().trim().toLowerCase().email() }),
      responses: {
        200: z.object({ hasAccount: z.boolean() }),
      },
      summary: 'Login step 1: is there an account for this email?',
    },
    // Step 2 of /login: email + password → session cookie.
    login: {
      method: 'POST',
      path: '/auth/login',
      body: z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address'),
        password: z.string().min(1, 'Enter your password').max(3000, 'Your password is too long'),
      }),
      responses: {
        200: AuthUser,
        401: Message, // wrong email or password (one message for both, on purpose)
      },
      summary: 'Log in with email + password (sets the session cookie)',
    },
    // Create an account with a password and log in (sets the session cookie).
    // The web form checks the same schema before sending, so the messages below are what the user sees.
    // The 8-character minimum is our own rule: airtable.com's server rules can't be seen without making an account.
    signup: {
      method: 'POST',
      path: '/auth/signup',
      body: z.object({
        email: z.string().trim().toLowerCase().email('Enter a valid email address'),
        name: z.string().trim().min(1, 'Enter your full name').max(200, 'Your name is too long'),
        password: z
          .string()
          .min(8, 'Use at least 8 characters for your password')
          .max(3000, 'Your password is too long'), // 3000 = airtable.com's maxlength
      }),
      responses: {
        201: AuthUser,
        409: Message, // email already taken
      },
      summary: 'Sign up with email + password (sets the session cookie)',
    },
    // Local development only: log in as any email, no password (the user is created on first use).
    // The API answers 404 unless DEV_LOGIN=true is in apps/api/.env, so it can never work on Railway.
    devLogin: {
      method: 'POST',
      path: '/auth/dev-login',
      body: z.object({ email: z.string().trim().toLowerCase().email() }),
      responses: {
        200: AuthUser,
        404: Message,
      },
      summary: 'Dev login: start a session for any email (sets the session cookie)',
    },
    // Who is logged in? Reads the session cookie. The web app's server calls this before showing Home.
    me: {
      method: 'GET',
      path: '/auth/me',
      responses: {
        200: AuthUser.extend({ avatarUrl: z.string().nullable() }), // Google users have a picture
        401: Message, // no cookie, unknown token or expired session
      },
      summary: 'The logged-in user (from the session cookie)',
    },
    // Log out: delete this session and clear the cookie (the account menu's "Log out", lesson 19).
    logout: {
      method: 'POST',
      path: '/auth/logout',
      body: z.object({}),
      responses: {
        200: Message,
      },
      summary: 'Log out (deletes the session, clears the cookie)',
    },
  },
  bases: {
    // Home page: every base in the logged-in user's workspaces, most recently opened first.
    list: {
      method: 'GET',
      path: '/bases',
      responses: {
        200: z.array(BaseSummary),
        401: Message,
      },
      summary: "The logged-in user's bases (Home page)",
    },
    // "Build an app on your own": a new empty base called "Untitled Base" (airtable.com's default name),
    // in the user's first workspace. Same path as list, different method: REST style.
    create: {
      method: 'POST',
      path: '/bases',
      body: z.object({}),
      responses: {
        201: BaseSummary,
        401: Message,
      },
      summary: 'Create a new empty base',
    },
    // ⋯ menu → Rename. PATCH = change part of one thing; :id in the path says which base.
    // 255 is our own limit (airtable.com's is not visible).
    rename: {
      method: 'PATCH',
      path: '/bases/:id',
      pathParams: z.object({ id: z.string() }),
      body: z.object({
        name: z.string().trim().min(1, 'Enter a name').max(255, 'That name is too long'),
      }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, or it belongs to someone else (same answer on purpose)
      },
      summary: 'Rename a base',
    },
       // ☆ on a card / row. PUT = "make it so": sending { starred: true } twice still means one star.
    star: {
      method: 'PUT',
      path: '/bases/:id/star',
      pathParams: z.object({ id: z.string() }),
      body: z.object({ starred: z.boolean() }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message,
      },
      summary: 'Star or unstar a base (for the logged-in user)',
    },
    // Account menu → Trash: the user's deleted bases, most recently deleted first.
    // /bases/trash doesn't clash with /bases/:id: there is no GET /bases/:id.
    trash: {
      method: 'GET',
      path: '/bases/trash',
      responses: {
        200: z.array(TrashedBase),
        401: Message,
      },
      summary: "The logged-in user's deleted bases (Trash)",
    },

    // Top-bar search (lesson 25): the user's bases whose name has words starting with what was typed,
    // best match first. GET with a query string: /bases/search?q=untit. Like /bases/trash, no clash with /bases/:id.
    search: {
      method: 'GET',
      path: '/bases/search',
      query: z.object({
        q: z.string().trim().min(1).max(200), // 200 = our own limit: nobody types a longer search
      }),
      responses: {
        200: z.array(BaseSummary),
        401: Message,
      },
      summary: "Full-text search over the logged-in user's base names",
    },
    // ⋯ menu → Delete. A "soft" delete: the row stays, deletedAt is set, and the base leaves Home.
    // The toast's UNDO (and the Trash in lesson 24b) bring it back with restore. DELETE needs no body.
    remove: {
      method: 'DELETE',
      path: '/bases/:id',
      pathParams: z.object({ id: z.string() }),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, someone else's, or already in the trash
      },
      summary: 'Move a base to the trash',
    },
    // Take a base out of the trash. POST because it is an action ("restore"), not a resource being replaced.
    restore: {
      method: 'POST',
      path: '/bases/:id/restore',
      pathParams: z.object({ id: z.string() }),
      body: z.object({}),
      responses: {
        200: BaseSummary,
        401: Message,
        404: Message, // no such base, someone else's, or not in the trash
      },
      summary: 'Restore a base from the trash',
    },
  },
});
