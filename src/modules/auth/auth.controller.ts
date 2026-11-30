import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Post, Req, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import type { Request } from 'express';
import { CurrentUser, Public } from '../../common/decorators';
import { UsuarioActual } from '../../common/auth.types';
import { LimiteFallos } from '../../common/limite-fallos';
import { AuthService } from './auth.service';

/**
 * Hasta 5 contraseñas malas por IP y correo cada 15 min (protege una cuenta concreta).
 * El tope por IP es alto (200) para frenar el ataque masivo sin bloquear a una oficina
 * entera que sale a internet con una misma IP pública.
 */
const limitePorCuenta = new LimiteFallos(5, 15 * 60_000);
const limitePorIp = new LimiteFallos(200, 15 * 60_000);
const MENSAJE_BLOQUEO = 'Demasiados intentos fallidos. Espere 15 minutos e intente de nuevo.';

class LoginDto {
  @IsEmail({}, { message: 'Ingrese un correo válido' }) email: string;
  @IsString() @MinLength(1) password: string;
}

class CambiarPasswordDto {
  @IsString() actual: string;
  @IsString() nueva: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ip = req.ip ?? 'desconocida';
    const cuenta = `${ip}|${dto.email.trim().toLowerCase()}`;
    if (limitePorCuenta.bloqueado(cuenta) || limitePorIp.bloqueado(ip)) {
      throw new HttpException(MENSAJE_BLOQUEO, HttpStatus.TOO_MANY_REQUESTS);
    }
    try {
      const r = await this.auth.login(dto.email, dto.password);
      limitePorCuenta.limpiar(cuenta);
      return r;
    } catch (e) {
      if (e instanceof UnauthorizedException) {
        limitePorCuenta.fallo(cuenta);
        limitePorIp.fallo(ip);
      }
      throw e;
    }
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: UsuarioActual) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Post('change-password')
  @HttpCode(200)
  cambiarPassword(@CurrentUser() user: UsuarioActual, @Body() dto: CambiarPasswordDto) {
    return this.auth.cambiarPassword(user, dto.actual, dto.nueva);
  }
}
