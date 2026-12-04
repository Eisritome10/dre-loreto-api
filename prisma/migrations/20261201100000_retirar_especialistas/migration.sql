-- Se retira el perfil de especialista. Para que ningún trámite quede detenido:
--   1. Lo abierto a nombre de un especialista pasa a su oficina, sin persona: lo toma la secretaría.
--   2. Los documentos en trámite que lo tenían como responsable quedan sin responsable.
--   3. Los especialistas quedan inactivos. No se borran: el historial y la auditoría los nombran.
-- El valor ESPECIALISTA se conserva en la enumeración para no perder ese historial.

UPDATE "derivaciones" AS d
SET "aAreaId" = COALESCE(d."aAreaId", u."areaId", d."deAreaId"),
    "aUsuarioId" = NULL
FROM "usuarios" AS u
WHERE d."aUsuarioId" = u."id"
  AND u."rol" = 'ESPECIALISTA'
  AND d."estado" IN ('PENDIENTE', 'RECIBIDA', 'EN_ESPERA');

UPDATE "documentos" AS doc
SET "responsableId" = NULL
FROM "usuarios" AS u
WHERE doc."responsableId" = u."id"
  AND u."rol" = 'ESPECIALISTA'
  AND doc."estado" IN ('REGISTRADO', 'DERIVADO', 'EN_ATENCION');

UPDATE "usuarios" SET "activo" = false WHERE "rol" = 'ESPECIALISTA';
