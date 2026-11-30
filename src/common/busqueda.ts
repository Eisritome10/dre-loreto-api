import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Tablas y columnas que se pueden buscar sin tildes. Lista fija: nunca viene del usuario. */
const TABLAS = {
  documentos: '"documentos"',
  instituciones: '"instituciones"',
} as const;

/**
 * Devuelve los ids cuyas columnas contienen el texto, sin distinguir mayúsculas ni tildes
 * ("Jose" encuentra "José"). Usa la extensión unaccent de PostgreSQL.
 * Tope de 10 000 coincidencias: si hay más, se afina el texto de búsqueda.
 */
export async function idsSinTildes(
  prisma: PrismaService,
  tabla: keyof typeof TABLAS,
  columnas: readonly string[],
  texto: string,
): Promise<string[]> {
  const termino = texto.trim();
  if (!termino) return [];
  const condiciones = columnas.map(
    (c) => Prisma.sql`position(lower(unaccent(${termino})) in lower(unaccent(${Prisma.raw(`"${c}"`)}))) > 0`,
  );
  const filas = await prisma.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT id FROM ${Prisma.raw(TABLAS[tabla])} WHERE ${Prisma.join(condiciones, ' OR ')} LIMIT 10000`,
  );
  return filas.map((f) => f.id);
}
