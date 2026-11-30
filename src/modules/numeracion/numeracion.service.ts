import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UsuarioActual } from '../../common/auth.types';

/** Nombre legible de una serie. Las claves son DOC:<tipo>:<área>:<año>, REG:<origen>:<área>:<año> o EXP:<año>. */
function nombreSerie(clave: string, areas: { id: string; codigo: string }[], tipos: { id: string; codigo: string }[]) {
  const [t, a, b, c] = clave.split(':');
  const area = (id: string) => areas.find((x) => x.id === id)?.codigo ?? id;
  if (t === 'DOC') return `Documento ${tipos.find((x) => x.id === a)?.codigo ?? a} · ${area(b)} · ${c}`;
  if (t === 'REG') return `Registro ${a} · ${area(b)} · ${c}`;
  return `Expediente de Mesa de Partes · ${a}`;
}

const CLAVE_VALIDA = /^(DOC|REG|EXP):/;

@Injectable()
export class NumeracionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listar() {
    const [series, areas, tipos] = await Promise.all([
      this.prisma.correlativo.findMany({ orderBy: { clave: 'asc' } }),
      this.prisma.area.findMany({ select: { id: true, codigo: true } }),
      this.prisma.tipoDocumento.findMany({ select: { id: true, codigo: true } }),
    ]);
    return series.map((s) => ({ clave: s.clave, ultimo: s.ultimo, nombre: nombreSerie(s.clave, areas, tipos) }));
  }

  /**
   * Fija el último número usado de una serie; el siguiente documento recibe `ultimo + 1`.
   * Bajarlo puede repetir números ya asignados, por eso exige confirmación explícita.
   */
  async ajustar(actor: UsuarioActual, clave: string, ultimo: number, confirmarBajada: boolean) {
    if (!CLAVE_VALIDA.test(clave)) throw new BadRequestException('La serie indicada no es válida');
    const antes = await this.prisma.correlativo.findUnique({ where: { clave } });
    if (antes && ultimo < antes.ultimo && !confirmarBajada) {
      throw new BadRequestException(
        `El último número usado es ${antes.ultimo}. Bajarlo puede repetir números ya asignados; confirme si está seguro.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.correlativo.upsert({ where: { clave }, update: { ultimo }, create: { clave, ultimo } });
      await this.audit.registrar(
        { usuarioId: actor.id, accion: 'AJUSTAR_NUMERACION', entidad: 'Correlativo', entidadId: clave, detalle: { antes: antes?.ultimo ?? null, despues: ultimo } },
        tx,
      );
    });
    return { clave, ultimo, antes: antes?.ultimo ?? null };
  }
}
