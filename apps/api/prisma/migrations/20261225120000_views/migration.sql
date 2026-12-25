-- Lesson 30b: views. One row = one saved view of a table ("Grid view"), in sidebar order (position).
-- Deleting a table row deletes its views (ON DELETE CASCADE); a soft-deleted table keeps them.

-- CreateTable
CREATE TABLE "View" (
    "id" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'grid',
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "View_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "View_tableId_position_idx" ON "View"("tableId", "position");

-- AddForeignKey
ALTER TABLE "View" ADD CONSTRAINT "View_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every table that already exists gets its first view, like a new table does (defaultTable). The id is made in
-- the database (gen_random_uuid, as in the 29b record copy); Prisma's cuid() only exists in Node.
INSERT INTO "View" ("id", "tableId", "name", "type", "position", "createdAt")
SELECT gen_random_uuid()::text, t."id", 'Grid view', 'grid', 0, now()
  FROM "Table" AS t;
