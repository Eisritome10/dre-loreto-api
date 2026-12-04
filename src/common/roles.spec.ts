import { RolUsuario } from '@prisma/client';
import { puedeRecibirDerivaciones, ROL_RETIRADO, ROLES_ASIGNABLES } from './roles';

describe('perfil de especialista retirado', () => {
  it('no se puede asignar a un usuario nuevo', () => {
    expect(ROL_RETIRADO).toBe(RolUsuario.ESPECIALISTA);
    expect(ROLES_ASIGNABLES).not.toContain(RolUsuario.ESPECIALISTA);
  });

  it('los demás perfiles siguen disponibles', () => {
    for (const r of [RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.DIRECTOR, RolUsuario.MESA_PARTES, RolUsuario.CONSULTA]) {
      expect(ROLES_ASIGNABLES).toContain(r);
    }
  });

  it('no recibe derivaciones ni el perfil de solo consulta', () => {
    expect(puedeRecibirDerivaciones(RolUsuario.ESPECIALISTA)).toBe(false);
    expect(puedeRecibirDerivaciones(RolUsuario.CONSULTA)).toBe(false);
  });

  it('secretaría, jefatura, Mesa de Partes y administración sí reciben', () => {
    for (const r of [RolUsuario.ADMIN, RolUsuario.SECRETARIA, RolUsuario.DIRECTOR, RolUsuario.MESA_PARTES]) {
      expect(puedeRecibirDerivaciones(r)).toBe(true);
    }
  });
});
