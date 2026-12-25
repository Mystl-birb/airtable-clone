-- Lesson 29b: soft delete for tables, like Base.deletedAt (lesson 24). A deleted table keeps its row, fields and
-- records; deletedAt says when it was deleted (NULL = not deleted). Every table query filters deletedAt IS NULL.
ALTER TABLE "Table" ADD COLUMN "deletedAt" TIMESTAMP(3);
