-- Lesson 47: a view's filter conditions ({"conjunction": "and" | "or", "conditions": [...]}; no conditions = every row)
ALTER TABLE "View" ADD COLUMN "filters" JSONB NOT NULL DEFAULT '{"conjunction":"and","conditions":[]}';
