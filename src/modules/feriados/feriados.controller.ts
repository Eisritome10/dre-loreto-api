import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@prisma/client';
import { IsDateString, IsString, MinLength } from 'class-validator';
import { CurrentUser, Roles } from '../../common/decorators';
import { UsuarioActual } from '../../common/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { parseFecha } from '../documents/documents.util';

class CrearFeriadoDto {
  @IsDateString() fecha: string;
  @IsString() @MinLength(3, { message: 'Indique el nombre del feriado' }) descripcion: string;
}

@ApiTags('Feriados')
@ApiBearerAuth()
@Controller('feriados')
export class FeriadosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Lista para que todos vean qué días no cuentan en los plazos. */
  @Get()
  listar() {
    return this.prisma.feriado.findMany({ orderBy: { fecha: 'asc' } });
  }

  @Post()
  @Roles(RolUsuario.ADMIN)
  async crear(@CurrentUser() actor: UsuarioActual, @Body() dto: CrearFeriadoDto) {
    const fecha = parseFecha(dto.fecha);
    if (await this.prisma.feriado.findUnique({ where: { fecha } })) throw new ConflictException('Ya está registrado un feriado en esa fecha');
    const feriado = await this.prisma.feriado.create({ data: { fecha, descripcion: dto.descripcion.trim() } });
    await this.audit.registrar({ usuarioId: actor.id, accion: 'CREAR', entidad: 'Feriado', entidadId: feriado.id, detalle: { fecha: dto.fecha, descripcion: feriado.descripcion } });
    return feriado;
  }

  @Delete(':id')
  @Roles(RolUsuario.ADMIN)
  @HttpCode(204)
  async eliminar(@CurrentUser() actor: UsuarioActual, @Param('id') id: string) {
    const feriado = await this.prisma.feriado.findUnique({ where: { id } });
    if (!feriado) throw new BadRequestException('El feriado no existe');
    await this.prisma.feriado.delete({ where: { id } });
    await this.audit.registrar({ usuarioId: actor.id, accion: 'ELIMINAR', entidad: 'Feriado', entidadId: id, detalle: { fecha: feriado.fecha.toISOString().slice(0, 10), descripcion: feriado.descripcion } });
  }
}
