-- CreateTable
CREATE TABLE "StarredBase" (
    "userId" TEXT NOT NULL,
    "baseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StarredBase_pkey" PRIMARY KEY ("userId","baseId")
);

-- CreateIndex
CREATE INDEX "StarredBase_baseId_idx" ON "StarredBase"("baseId");

-- AddForeignKey
ALTER TABLE "StarredBase" ADD CONSTRAINT "StarredBase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StarredBase" ADD CONSTRAINT "StarredBase_baseId_fkey" FOREIGN KEY ("baseId") REFERENCES "Base"("id") ON DELETE CASCADE ON UPDATE CASCADE;

