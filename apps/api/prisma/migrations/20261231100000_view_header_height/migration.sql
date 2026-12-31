-- The grid's header row height in px, one for the whole row (dragged at a header's bottom edge). 32 = airtable.com's
-- default (measured in lesson 32).
ALTER TABLE "View" ADD COLUMN "headerHeight" INTEGER NOT NULL DEFAULT 32;
