-- Lesson 37: resizable columns. Each view keeps its own column widths, by field id ({"fldX": 240});
-- a field that is not in it is drawn 180 wide (the default), so every existing view starts with {}.

-- AlterTable
ALTER TABLE "View" ADD COLUMN     "columnWidths" JSONB NOT NULL DEFAULT '{}';
