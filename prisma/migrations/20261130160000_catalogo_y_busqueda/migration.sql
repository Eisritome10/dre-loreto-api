-- Búsqueda sin distinguir tildes (usada por la búsqueda de documentos)
CREATE EXTENSION IF NOT EXISTS unaccent;

-- CreateEnum
CREATE TYPE "TipoRemitente" AS ENUM ('INSTITUCION', 'PERSONA');

-- CreateTable
CREATE TABLE "instituciones" (
    "id" TEXT NOT NULL,
    "tipo" "TipoRemitente" NOT NULL DEFAULT 'INSTITUCION',
    "nombre" TEXT NOT NULL,
    "codigoModular" TEXT,
    "ruc" TEXT,
    "dni" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instituciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instituciones_codigoModular_key" ON "instituciones"("codigoModular");
CREATE UNIQUE INDEX "instituciones_ruc_key" ON "instituciones"("ruc");
CREATE UNIQUE INDEX "instituciones_dni_key" ON "instituciones"("dni");
CREATE INDEX "instituciones_nombre_idx" ON "instituciones"("nombre");

-- AlterTable
ALTER TABLE "documentos" ADD COLUMN "institucionId" TEXT;

-- CreateIndex
CREATE INDEX "documentos_institucionId_idx" ON "documentos"("institucionId");

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_institucionId_fkey" FOREIGN KEY ("institucionId") REFERENCES "instituciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
