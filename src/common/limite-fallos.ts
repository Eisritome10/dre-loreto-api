/**
 * Cuenta los fallos por clave (p. ej. IP o IP + correo) dentro de una ventana de tiempo.
 * Pasado el máximo, la clave queda bloqueada hasta que la ventana expire o se limpie con `limpiar`.
 * Es en memoria: se reinicia con el proceso, suficiente para una sola instancia de la API.
 */
export class LimiteFallos {
  private readonly fallos = new Map<string, { cuenta: number; desde: number }>();

  constructor(
    private readonly max: number,
    private readonly ventanaMs: number,
  ) {}

  bloqueado(clave: string): boolean {
    const r = this.vigente(clave);
    return !!r && r.cuenta >= this.max;
  }

  fallo(clave: string): void {
    this.podar();
    const r = this.vigente(clave);
    if (r) r.cuenta += 1;
    else this.fallos.set(clave, { cuenta: 1, desde: Date.now() });
  }

  limpiar(clave: string): void {
    this.fallos.delete(clave);
  }

  private vigente(clave: string) {
    const r = this.fallos.get(clave);
    if (r && Date.now() - r.desde >= this.ventanaMs) {
      this.fallos.delete(clave);
      return undefined;
    }
    return r;
  }

  private podar() {
    const ahora = Date.now();
    for (const [clave, r] of this.fallos) if (ahora - r.desde >= this.ventanaMs) this.fallos.delete(clave);
  }
}
