-- Lesson 26: a base holds tables; a table has fields (columns) and records (rows).
-- Generated with `prisma migrate diff` from the new schema, then the backfill at the end added by hand.

-- CreateTable
CREATE TABLE "Table" (
    "id" TEXT NOT NULL,
    "baseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Table_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Field" (
    "id" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '{}',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Field_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Record" (
    "id" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "cells" JSONB NOT NULL DEFAULT '{}',
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Table_baseId_idx" ON "Table"("baseId");

-- CreateIndex
CREATE INDEX "Field_tableId_idx" ON "Field"("tableId");

-- CreateIndex
CREATE INDEX "Record_tableId_position_idx" ON "Record"("tableId", "position");

-- AddForeignKey
ALTER TABLE "Table" ADD CONSTRAINT "Table_baseId_fkey" FOREIGN KEY ("baseId") REFERENCES "Base"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Field" ADD CONSTRAINT "Field_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Record" ADD CONSTRAINT "Record_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Backfill: every base that already exists gets airtable.com's default table, like a new base does
-- (POST /bases creates the same thing in TypeScript). Measured on airtable.com: "Table 1", these 6 fields in
-- this order, and 3 empty records. gen_random_uuid() makes the ids here (Prisma's cuid() only exists in
-- TypeScript); both are just unique strings, so the app doesn't care which kind it gets.
INSERT INTO "Table" ("id", "baseId", "name", "position")
SELECT gen_random_uuid()::text, b."id", 'Table 1', 0
FROM "Base" b;

INSERT INTO "Field" ("id", "tableId", "name", "type", "isPrimary", "position")
SELECT gen_random_uuid()::text, t."id", f.name, f.type, f.pos = 0, f.pos
FROM "Table" t
CROSS JOIN (VALUES
  ('Name', 'singleLineText', 0),
  ('Notes', 'multilineText', 1),
  ('Assignee', 'singleCollaborator', 2),
  ('Status', 'singleSelect', 3),
  ('Attachments', 'multipleAttachments', 4),
  ('Attachment Summary', 'aiText', 5)
) AS f(name, type, pos);

INSERT INTO "Record" ("id", "tableId", "position", "updatedAt")
SELECT gen_random_uuid()::text, t."id", r.pos, CURRENT_TIMESTAMP
FROM "Table" t
CROSS JOIN generate_series(0, 2) AS r(pos);
