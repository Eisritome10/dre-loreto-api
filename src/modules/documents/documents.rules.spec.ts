import { EstadoDocumento, RolUsuario } from '@prisma/client';
import { puedeMarcarseListo, tomaDerivacionesDeOficina } from './documents.rules';

describe('reglas de derivación y de listo para recoger', () => {
  it('solo la secretaría, mesa de partes, la dirección y el admin toman lo dirigido a una oficina', () => {
    expect(tomaDerivacionesDeOficina(RolUsuario.SECRETARIA)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.MESA_PARTES)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.DIRECTOR)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.ADMIN)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.ESPECIALISTA)).toBe(false);
    expect(tomaDerivacionesDeOficina(RolUsuario.CONSULTA)).toBe(false);
  });

  it('listo para recoger exige un documento atendido o archivado', () => {
    expect(puedeMarcarseListo(EstadoDocumento.ATENDIDO)).toBe(true);
    expect(puedeMarcarseListo(EstadoDocumento.ARCHIVADO)).toBe(true);
    expect(puedeMarcarseListo(EstadoDocumento.DERIVADO)).toBe(false);
    expect(puedeMarcarseListo(EstadoDocumento.REGISTRADO)).toBe(false);
  });
});
