-- Lesson 46: a view's sorts (a jsonb list of {fieldId, direction}; [] = no sort)
ALTER TABLE "View" ADD COLUMN "sorts" JSONB NOT NULL DEFAULT '[]';
