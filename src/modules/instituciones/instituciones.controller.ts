import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/decorators';
import { UsuarioActual } from '../../common/auth.types';
import { ROLES_GESTION } from '../documents/documents.rules';
import { ActualizarInstitucionDto, BuscarInstitucionesQuery, CrearInstitucionDto } from './instituciones.dto';
import { InstitucionesService } from './instituciones.service';

@ApiTags('Instituciones')
@ApiBearerAuth()
@Controller('instituciones')
export class InstitucionesController {
  constructor(private readonly service: InstitucionesService) {}

  /** Todos los perfiles buscan remitentes al registrar; CONSULTA también los ve. */
  @Get()
  buscar(@Query() q: BuscarInstitucionesQuery, @CurrentUser() u: UsuarioActual) {
    // Solo gestión ve inactivas
    if (q.incluirInactivas === 'true' && !ROLES_GESTION.includes(u.rol)) q.incluirInactivas = 'false';
    return this.service.buscar(q);
  }

  @Post()
  @Roles(...ROLES_GESTION)
  crear(@CurrentUser() u: UsuarioActual, @Body() dto: CrearInstitucionDto) {
    return this.service.crear(u.id, dto);
  }

  @Patch(':id')
  @Roles(...ROLES_GESTION)
  actualizar(@CurrentUser() u: UsuarioActual, @Param('id') id: string, @Body() dto: ActualizarInstitucionDto) {
    return this.service.actualizar(u.id, id, dto);
  }
}
