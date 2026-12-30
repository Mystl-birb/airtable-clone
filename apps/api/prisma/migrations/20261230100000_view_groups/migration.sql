-- Lesson 48: a view's group levels ([{"fieldId": ..., "direction": "asc" | "desc"}, ...]; [] = not grouped)
ALTER TABLE "View" ADD COLUMN "groups" JSONB NOT NULL DEFAULT '[]';
