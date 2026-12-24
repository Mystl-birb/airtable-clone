-- Local development only: sample data for the Home page until "Create a base" exists (lesson 21).
-- Safe to run more than once: it only adds a workspace to users who have none, and bases to empty workspaces.
-- Run from apps/api:  pnpm exec prisma db execute --file prisma/seed-dev.sql --schema prisma/schema.prisma

-- 1. Every user gets "My First Workspace" (airtable.com gives new accounts one with this name)
INSERT INTO "Workspace" ("id", "name", "ownerId")
SELECT 'ws' || substr(md5(random()::text || u."id"), 1, 23), 'My First Workspace', u."id"
FROM "User" u
WHERE NOT EXISTS (SELECT 1 FROM "Workspace" w WHERE w."ownerId" = u."id");

-- 2. Four sample bases per empty workspace, "opened" at different times so the "Opened ..." filter has something to filter
INSERT INTO "Base" ("id", "name", "color", "workspaceId", "lastOpenedAt", "updatedAt")
SELECT 'bs' || substr(md5(random()::text || w."id" || v.name), 1, 23), v.name, v.color, w."id", now() - v.ago, now()
FROM "Workspace" w
CROSS JOIN (VALUES
  ('Product launch',   'blueDusty',   interval '2 minutes'),
  ('Untitled Base',    'redDusty',    interval '19 hours'),
  ('Content calendar', 'greenDusty',  interval '5 days'),
  ('Hiring pipeline',  'purpleDusty', interval '40 days')
) AS v(name, color, ago)
WHERE NOT EXISTS (SELECT 1 FROM "Base" b WHERE b."workspaceId" = w."id");
