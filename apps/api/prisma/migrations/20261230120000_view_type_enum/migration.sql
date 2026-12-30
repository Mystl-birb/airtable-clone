-- Lesson 51: View.type becomes an enum (grid | list). Every existing view is 'grid'.
CREATE TYPE "ViewType" AS ENUM ('grid', 'list');

ALTER TABLE "View" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "View" ALTER COLUMN "type" TYPE "ViewType" USING ("type"::"ViewType");
ALTER TABLE "View" ALTER COLUMN "type" SET DEFAULT 'grid';
