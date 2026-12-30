-- Lesson 46c: the number of frozen columns per view (1 = only the primary field)
ALTER TABLE "View" ADD COLUMN "frozenColumns" INTEGER NOT NULL DEFAULT 1;
