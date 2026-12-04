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
 * Ya no hay especialistas: la secretaría de la oficina es quien recibe y atiende lo dirigido a la oficina.
 */
export const tomaDerivacionesDeOficina = (rol: RolUsuario) => ROLES_GESTION.includes(rol);

/**
 * Retirar una derivación que el destinatario todavía no recibió (no aplica a los vistos buenos).
 * Puede hacerlo quien derivó, la dirección, el admin o la secretaría de la oficina desde la que salió;
 * la secretaría de otra oficina no puede deshacer derivaciones ajenas.
 */
export const puedeRetirarDerivacion = (
  usuario: { id: string; rol: RolUsuario; areaId: string | null },
  der: { deUsuarioId: string; deAreaId: string | null; esVistoBueno: boolean; estado: EstadoDerivacion },
) =>
  !der.esVistoBueno &&
  der.estado === EstadoDerivacion.PENDIENTE &&
  (der.deUsuarioId === usuario.id ||
    usuario.rol === RolUsuario.ADMIN ||
    usuario.rol === RolUsuario.DIRECTOR ||
    (usuario.rol === RolUsuario.SECRETARIA && !!usuario.areaId && der.deAreaId === usuario.areaId));

/**
 * Derivar a otra oficina. Ya no hay especialistas a quienes pasar el trabajo, así que la secretaría atiende
 * lo que recibe y no lo vuelve a derivar: solo envía los documentos que registró su propia oficina.
 * Mesa de Partes, la jefatura y el admin sí reparten los documentos entre oficinas.
 */
export const puedeDerivarDocumento = (usuario: { rol: RolUsuario; areaId: string | null }, doc: { areaId: string }) =>
  usuario.rol === RolUsuario.ADMIN ||
  usuario.rol === RolUsuario.DIRECTOR ||
  usuario.rol === RolUsuario.MESA_PARTES ||
  (usuario.rol === RolUsuario.SECRETARIA && !!usuario.areaId && doc.areaId === usuario.areaId);

/** Se entrega al ciudadano un documento ya atendido y marcado como listo, una sola vez. */
export const puedeEntregarse = (estado: EstadoDocumento, listo: boolean, yaEntregado: boolean) =>
  listo && !yaEntregado && (estado === EstadoDocumento.ATENDIDO || estado === EstadoDocumento.ARCHIVADO);

/** Solo un documento atendido o archivado se puede marcar como listo para recoger. */
export const puedeMarcarseListo = (estado: EstadoDocumento) => estado === EstadoDocumento.ATENDIDO || estado === EstadoDocumento.ARCHIVADO;
