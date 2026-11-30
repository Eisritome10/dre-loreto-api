import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CurrentUser } from '../../common/decorators';
import { UsuarioActual } from '../../common/auth.types';
import { DashboardService } from './dashboard.service';

class ResumenQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) anio?: number;
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
  @IsOptional() @IsString() areaId?: string;
}

@ApiTags('Panel')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** Contadores personales ("5 por recibir, 3 por vencer") para el inicio. */
  @Get('mine')
  mine(@CurrentUser() u: UsuarioActual) {
    return this.dashboard.mios(u);
  }

  /** Indicadores: por año o por rango de fechas, y opcionalmente por oficina. */
  @Get('summary')
  summary(@CurrentUser() u: UsuarioActual, @Query() q: ResumenQuery) {
    return this.dashboard.resumen(u, q);
  }
}
