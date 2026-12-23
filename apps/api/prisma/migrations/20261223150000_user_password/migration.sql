-- Lesson 14b: password sign-up. NULL for people who log in without a password (dev login, Google in lesson 16).
-- AlterTable
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
