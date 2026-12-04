import { EstadoDerivacion, EstadoDocumento, RolUsuario } from '@prisma/client';
import { puedeDerivarDocumento, yaDerivadoAlDestino, puedeEntregarse, puedeMarcarseListo, puedeRetirarDerivacion, tomaDerivacionesDeOficina } from './documents.rules';

describe('reglas de derivación y de listo para recoger', () => {
  it('solo la secretaría, mesa de partes, la dirección y el admin toman lo dirigido a una oficina', () => {
    expect(tomaDerivacionesDeOficina(RolUsuario.SECRETARIA)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.MESA_PARTES)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.DIRECTOR)).toBe(true);
    expect(tomaDerivacionesDeOficina(RolUsuario.ADMIN)).toBe(true);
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
  const base = { deUsuarioId: 'sec-1', deAreaId: 'area-1', esVistoBueno: false, estado: EstadoDerivacion.PENDIENTE };
  const u = (id: string, rol: RolUsuario, areaId = 'area-1') => ({ id, rol, areaId });

  it('solo quien derivó (o la jefatura) retira una derivación no recibida', () => {
    expect(puedeRetirarDerivacion(u('sec-1', RolUsuario.SECRETARIA), base)).toBe(true);
    expect(puedeRetirarDerivacion(u('otro', RolUsuario.DIRECTOR, 'area-2'), base)).toBe(true);
    expect(puedeRetirarDerivacion(u('otro', RolUsuario.MESA_PARTES), base)).toBe(false);
    expect(puedeRetirarDerivacion(u('sec-1', RolUsuario.SECRETARIA), { ...base, estado: EstadoDerivacion.RECIBIDA })).toBe(false);
    expect(puedeRetirarDerivacion(u('sec-1', RolUsuario.SECRETARIA), { ...base, esVistoBueno: true })).toBe(false);
  });

  it('la secretaría retira lo salido de su oficina, no lo de otra', () => {
    expect(puedeRetirarDerivacion(u('sec-2', RolUsuario.SECRETARIA, 'area-1'), base)).toBe(true);
    expect(puedeRetirarDerivacion(u('sec-3', RolUsuario.SECRETARIA, 'area-2'), base)).toBe(false);
    expect(puedeRetirarDerivacion(u('mesa', RolUsuario.MESA_PARTES, 'area-2'), base)).toBe(false);
  });

  it('la entrega exige listo, atendido y no entregado antes', () => {
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, true, false)).toBe(true);
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, false, false)).toBe(false);
    expect(puedeEntregarse(EstadoDocumento.DERIVADO, true, false)).toBe(false);
    expect(puedeEntregarse(EstadoDocumento.ATENDIDO, true, true)).toBe(false);
  });
});

describe('puedeDerivarDocumento', () => {
  const doc = { areaId: 'infra' };
  it('la secretaría no vuelve a derivar lo que recibió de otra oficina', () => {
    expect(puedeDerivarDocumento({ rol: RolUsuario.SECRETARIA, areaId: 'infra' }, { areaId: 'mesa' })).toBe(false);
  });
  it('la secretaría envía los documentos de su propia oficina', () => {
    expect(puedeDerivarDocumento({ rol: RolUsuario.SECRETARIA, areaId: 'infra' }, doc)).toBe(true);
  });
  it('Mesa de Partes, la jefatura y el admin reparten entre oficinas', () => {
    for (const rol of [RolUsuario.MESA_PARTES, RolUsuario.DIRECTOR, RolUsuario.ADMIN]) {
      expect(puedeDerivarDocumento({ rol, areaId: 'otra' }, doc)).toBe(true);
    }
  });
  it('quien solo consulta no deriva', () => {
    expect(puedeDerivarDocumento({ rol: RolUsuario.CONSULTA, areaId: 'infra' }, doc)).toBe(false);
  });
});

describe('yaDerivadoAlDestino', () => {
  const abierta = { aAreaId: 'infra', aUsuarioId: null, esVistoBueno: false };
  it('no deja derivar dos veces a la misma oficina', () => {
    expect(yaDerivadoAlDestino([abierta], { aAreaId: 'infra', aUsuarioId: null })).toBe(true);
  });
  it('permite derivar a otra oficina o a una persona de esa oficina', () => {
    expect(yaDerivadoAlDestino([abierta], { aAreaId: 'dgp', aUsuarioId: null })).toBe(false);
    expect(yaDerivadoAlDestino([abierta], { aAreaId: 'infra', aUsuarioId: 'u1' })).toBe(false);
  });
  it('los vistos buenos no cuentan como derivación repetida', () => {
    expect(yaDerivadoAlDestino([{ ...abierta, esVistoBueno: true }], { aAreaId: 'infra', aUsuarioId: null })).toBe(false);
  });
});
