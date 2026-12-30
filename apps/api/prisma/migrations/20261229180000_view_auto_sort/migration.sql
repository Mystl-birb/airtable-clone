-- Lesson 46b: "Automatically sort records" per view (true = the rows follow the sorts; false = only "Sort" reorders them)
ALTER TABLE "View" ADD COLUMN "autoSort" BOOLEAN NOT NULL DEFAULT true;
