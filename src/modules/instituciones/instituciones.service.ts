import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { idsSinTildes } from '../../common/busqueda';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ActualizarInstitucionDto, BuscarInstitucionesQuery, CrearInstitucionDto } from './instituciones.dto';

const LIMITE_BUSQUEDA = 50;

@Injectable()
export class InstitucionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Búsqueda para autocompletar el remitente: sin tildes, por nombre o por código. */
  async buscar(q: BuscarInstitucionesQuery) {
    const where: Prisma.InstitucionWhereInput = {
      ...(q.tipo ? { tipo: q.tipo } : {}),
      ...(q.incluirInactivas === 'true' ? {} : { activo: true }),
    };
    const texto = q.q?.trim();
    if (texto) {
      const ids = await idsSinTildes(this.prisma, 'instituciones', ['nombre', 'codigoModular', 'ruc', 'dni'], texto);
      where.id = { in: ids };
    }
    return this.prisma.institucion.findMany({ where, orderBy: { nombre: 'asc' }, take: LIMITE_BUSQUEDA });
  }

  async crear(actorId: string, d: CrearInstitucionDto) {
    const datos = this.datos(d);
    try {
      const creada = await this.prisma.institucion.create({ data: { tipo: d.tipo, nombre: d.nombre.trim(), ...datos } });
      await this.audit.registrar({ usuarioId: actorId, accion: 'CREAR', entidad: 'Institucion', entidadId: creada.id, detalle: { nombre: creada.nombre, tipo: creada.tipo } });
      return creada;
    } catch (e) {
      throw this.conflicto(e);
    }
  }

  async actualizar(actorId: string, id: string, d: ActualizarInstitucionDto) {
    const existe = await this.prisma.institucion.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('La institución no existe');
    try {
      const actualizada = await this.prisma.institucion.update({
        where: { id },
        data: {
          ...(d.nombre !== undefined ? { nombre: d.nombre.trim() } : {}),
          ...(d.activo !== undefined ? { activo: d.activo } : {}),
          ...this.datos(d),
        },
      });
      await this.audit.registrar({ usuarioId: actorId, accion: 'ACTUALIZAR', entidad: 'Institucion', entidadId: id, detalle: { nombre: actualizada.nombre, activo: actualizada.activo } });
      return actualizada;
    } catch (e) {
      throw this.conflicto(e);
    }
  }

  /** Vacío borra el código; ausente lo deja como está. */
  private datos(d: { codigoModular?: string; ruc?: string; dni?: string }) {
    return {
      ...(d.codigoModular !== undefined ? { codigoModular: d.codigoModular || null } : {}),
      ...(d.ruc !== undefined ? { ruc: d.ruc || null } : {}),
      ...(d.dni !== undefined ? { dni: d.dni || null } : {}),
    };
  }

  private conflicto(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException('Ya existe una institución con ese código, RUC o DNI');
    }
    return e;
  }
}
