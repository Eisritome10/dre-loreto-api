import { EstadoDerivacion, EstadoDocumento, RolUsuario } from '@prisma/client';
import { puedeEntregarse, puedeMarcarseListo, puedeRetirarDerivacion, tomaDerivacionesDeOficina } from './documents.rules';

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

describe('retirar derivación y entrega', () => {
  const base = { deUsuarioId: 'sec-1', esVistoBueno: false, estado: EstadoDerivacion.PENDIENTE };

  it('solo quien derivó (o gestión de cierre) retira una derivación no recibida', () => {
    expect(puedeRetirarDerivacion({ id: 'sec-1', rol: RolUsuario.SECRETARIA }, base)).toBe(true);
    expect(puedeRetirarDerivacion({ id: 'otro', rol: RolUsuario.DIRECTOR }, base)).toBe(true);
    expect(puedeRetirarDerivacion({ id: 'otro', rol: RolUsuario.ESPECIALISTA }, base)).toBe(false);
    expect(puedeRetirarDerivacion({ id: 'sec-1', rol: RolUsuario.SECRETARIA }, { ...base, estado: EstadoDerivacion.RECIBIDA })).toBe(false);
    expect(puedeRetirarDerivacion({ id: 'sec-1', rol: RolUsuario.SECRETARIA }, { ...base, esVistoBueno: true })).toBe(false);
  });

  it('la entrega exige listo, atendido y no entregado antes', () => {
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, true, false)).toBe(true);
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, false, false)).toBe(false);
    expect(puedeEntregarse(EstadoDocumento.DERIVADO, true, false)).toBe(false);
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, true, true)).toBe(false);
  });
});
