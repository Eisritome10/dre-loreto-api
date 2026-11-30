-- AlterTable
ALTER TABLE "documentos" ADD COLUMN "respondeAId" TEXT;

-- CreateIndex
CREATE INDEX "documentos_respondeAId_idx" ON "documentos"("respondeAId");

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_respondeAId_fkey" FOREIGN KEY ("respondeAId") REFERENCES "documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
