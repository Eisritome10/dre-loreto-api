import { LimiteFallos } from './limite-fallos';

describe('LimiteFallos', () => {
  it('bloquea tras el máximo de fallos y libera al limpiar', () => {
    const l = new LimiteFallos(3, 60_000);
    l.fallo('a');
    l.fallo('a');
    expect(l.bloqueado('a')).toBe(false);
    l.fallo('a');
    expect(l.bloqueado('a')).toBe(true);
    expect(l.bloqueado('b')).toBe(false);
    l.limpiar('a');
    expect(l.bloqueado('a')).toBe(false);
  });

  it('olvida los fallos cuando expira la ventana', () => {
    jest.useFakeTimers({ now: 0 });
    const l = new LimiteFallos(1, 1_000);
    l.fallo('a');
    expect(l.bloqueado('a')).toBe(true);
    jest.setSystemTime(1_000);
    expect(l.bloqueado('a')).toBe(false);
    jest.useRealTimers();
  });
});
