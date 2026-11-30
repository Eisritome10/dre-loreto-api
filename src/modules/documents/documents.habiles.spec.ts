import { diasHabilesEntre, esHabil, sumarDiasHabiles } from './documents.util';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const SIN_FERIADOS = new Set<string>();

describe('días hábiles', () => {
  it('sábado y domingo no son hábiles', () => {
    expect(esHabil(d('2026-12-05'), SIN_FERIADOS)).toBe(false); // sábado
    expect(esHabil(d('2026-12-06'), SIN_FERIADOS)).toBe(false); // domingo
    expect(esHabil(d('2026-12-07'), SIN_FERIADOS)).toBe(true); // lunes
  });

  it('un feriado no es hábil', () => {
    expect(esHabil(d('2026-12-08'), new Set(['2026-12-08']))).toBe(false);
  });

  it('3 días hábiles desde un viernes caen el miércoles siguiente', () => {
    // viernes 4 dic 2026 -> lunes 7, martes 8, miércoles 9
    expect(sumarDiasHabiles(d('2026-12-04'), 3, SIN_FERIADOS).toISOString().slice(0, 10)).toBe('2026-12-09');
  });

  it('un feriado en medio alarga el plazo', () => {
    // viernes 4 -> lunes 7 (1), martes 8 es feriado, miércoles 9 (2), jueves 10 (3)
    expect(sumarDiasHabiles(d('2026-12-04'), 3, new Set(['2026-12-08'])).toISOString().slice(0, 10)).toBe('2026-12-10');
  });

  it('cuenta los días hábiles hasta una fecha, sin contar el inicio', () => {
    // desde viernes 4 hasta lunes 7 hay 1 día hábil
    expect(diasHabilesEntre(d('2026-12-04'), d('2026-12-07'), SIN_FERIADOS)).toBe(1);
    expect(diasHabilesEntre(d('2026-12-07'), d('2026-12-07'), SIN_FERIADOS)).toBe(0);
  });
});
