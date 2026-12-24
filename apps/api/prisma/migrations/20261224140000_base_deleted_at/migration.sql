-- Lesson 24: soft delete. A deleted base keeps its row; deletedAt says when it went to the trash (NULL = not deleted).
ALTER TABLE "Base" ADD COLUMN "deletedAt" TIMESTAMP(3);
