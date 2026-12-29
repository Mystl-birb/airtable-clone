-- Lesson 45: hide fields + field order, per view. Both are lists of field ids; every existing view starts with
-- nothing hidden and the table's own field order ([]).

-- AlterTable
ALTER TABLE "View" ADD COLUMN     "fieldOrder" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "hiddenFields" JSONB NOT NULL DEFAULT '[]';
