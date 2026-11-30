import { TipoRemitente } from '@prisma/client';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, Matches, MinLength, ValidateIf } from 'class-validator';

/** Vacío significa "sin dato": los códigos solo se validan si traen valor. */
export class CrearInstitucionDto {
  @IsEnum(TipoRemitente) tipo: TipoRemitente;
  @IsString() @MinLength(3, { message: 'Indique el nombre' }) nombre: string;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{7}$/, { message: 'El código modular tiene 7 dígitos' }) codigoModular?: string;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{11}$/, { message: 'El RUC tiene 11 dígitos' }) ruc?: string;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{8}$/, { message: 'El DNI tiene 8 dígitos' }) dni?: string;
}

export class ActualizarInstitucionDto {
  @IsOptional() @IsString() @MinLength(3, { message: 'Indique el nombre' }) nombre?: string;
  @IsOptional() @IsBoolean() activo?: boolean;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{7}$/, { message: 'El código modular tiene 7 dígitos' }) codigoModular?: string;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{11}$/, { message: 'El RUC tiene 11 dígitos' }) ruc?: string;
  @ValidateIf((_, v) => !!v) @Matches(/^\d{8}$/, { message: 'El DNI tiene 8 dígitos' }) dni?: string;
}

export class BuscarInstitucionesQuery {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsEnum(TipoRemitente) tipo?: TipoRemitente;
  /** Llega como texto desde la URL: "true" o "false". */
  @IsOptional() @IsIn(['true', 'false']) incluirInactivas?: string;
}
