-- Full-text search over base names (lesson 25).
-- A generated column: Postgres recomputes it on every INSERT/UPDATE of "name", so the app never writes it.
-- 'simple' config = lowercase + split into words, no stemming and no stop words (base names are short labels,
-- often not English, and "The" or "Project" must still be findable).
ALTER TABLE "Base"
  ADD COLUMN "searchVector" tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', coalesce("name", ''))) STORED;

-- GIN = an inverted index (word → rows), what makes "searchVector @@ query" fast.
CREATE INDEX "Base_searchVector_idx" ON "Base" USING GIN ("searchVector");
