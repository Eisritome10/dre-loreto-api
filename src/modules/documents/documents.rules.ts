import { EstadoDerivacion, EstadoDocumento, RolUsuario } from '@prisma/client';

/** Registran, derivan y anulan. Mesa de Partes solo registra y deriva los documentos externos. */
export const ROLES_GESTION: RolUsuario[] = [RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.DIRECTOR, RolUsuario.MESA_PARTES];
/** Además archivan, numeran al firmar y arman circuitos de vistos buenos. */
export const ROLES_CIERRE: RolUsuario[] = [RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.DIRECTOR];
export const ESTADOS_CERRADOS: EstadoDocumento[] = [EstadoDocumento.ANULADO, EstadoDocumento.ARCHIVADO];
export const ABIERTAS: EstadoDerivacion[] = [EstadoDerivacion.PENDIENTE, EstadoDerivacion.RECIBIDA];
export const PENDIENTES_O_ESPERA: EstadoDerivacion[] = [...ABIERTAS, EstadoDerivacion.EN_ESPERA];

/**
 * Una derivación dirigida solo a una oficina (sin persona) la reciben la secretaría, mesa de partes o la jefatura.
 * El especialista solo ve y actúa sobre lo dirigido a él; si no, se le muestra en su bandeja y luego no se puede abrir.
 */
export const tomaDerivacionesDeOficina = (rol: RolUsuario) => ROLES_GESTION.includes(rol);

/** Solo un documento atendido o archivado se puede marcar como listo para recoger. */
export const puedeMarcarseListo = (estado: EstadoDocumento) => estado === EstadoDocumento.ATENDIDO || estado === EstadoDocumento.ARCHIVADO;
