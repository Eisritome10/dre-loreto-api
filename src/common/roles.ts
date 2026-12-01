import { RolUsuario } from '@prisma/client';

/**
 * El perfil de especialista se retiró: ya no se crea, no recibe derivaciones y no actúa en el sistema.
 * El valor sigue en la enumeración de la base solo para no perder el historial de quienes lo tuvieron.
 */
export const ROL_RETIRADO = RolUsuario.ESPECIALISTA;

/** Perfiles que se pueden asignar al crear o editar un usuario. */
export const ROLES_ASIGNABLES: RolUsuario[] = Object.values(RolUsuario).filter((r) => r !== ROL_RETIRADO);

/** Quién puede ser destinatario de una derivación a su nombre. Quien solo consulta, o ya no existe como perfil, no. */
export const puedeRecibirDerivaciones = (rol: RolUsuario) => rol !== RolUsuario.CONSULTA && rol !== ROL_RETIRADO;

export const MENSAJE_ROL_RETIRADO = 'El perfil de especialista ya no existe. Elija otro perfil (secretaría, jefatura, Mesa de Partes o consulta).';
