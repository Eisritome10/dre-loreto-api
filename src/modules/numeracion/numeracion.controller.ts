import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolUsuario } from '@prisma/client';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CurrentUser, Roles } from '../../common/decorators';
import { UsuarioActual } from '../../common/auth.types';
import { NumeracionService } from './numeracion.service';

class AjustarNumeracionDto {
  @IsString() clave: string;
  @IsInt() @Min(0) @Max(100_000_000) ultimo: number;
  @IsOptional() @IsBoolean() confirmarBajada?: boolean;
}

@ApiTags('Numeración')
@ApiBearerAuth()
@Roles(RolUsuario.ADMIN)
@Controller('numeracion')
export class NumeracionController {
  constructor(private readonly numeracion: NumeracionService) {}

  @Get()
  listar() {
    return this.numeracion.listar();
  }

  @Patch()
  ajustar(@CurrentUser() actor: UsuarioActual, @Body() dto: AjustarNumeracionDto) {
    return this.numeracion.ajustar(actor, dto.clave, dto.ultimo, dto.confirmarBajada ?? false);
  }
}
