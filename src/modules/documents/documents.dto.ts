import { EstadoDocumento, OrigenDocumento, PrioridadDocumento } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';

const TELEFONO = /^[0-9+ ()-]{6,20}$/;

export class CrearDocumentoDto {
  @IsEnum(OrigenDocumento) origen: OrigenDocumento;
  @IsString() tipoDocumentoId: string;
  /** Solo ADMIN y DIRECTOR pueden registrar en otra área; el resto usa la suya. */
  @IsOptional() @IsString() areaId?: string;
  @IsOptional() @IsDateString() fechaIngreso?: string;
  @IsOptional() @IsDateString() fechaDocumento?: string;
  /** Fecha en que Mesa de Partes lo recibió, si es anterior a la llegada a esta oficina. */
  @IsOptional() @IsDateString() fechaMesaPartes?: string;
  @IsOptional() @IsString() numeroDocumento?: string;
  @IsOptional() @IsString() remitente?: string;
  /** Remitente elegido del catálogo: si se indica, su nombre reemplaza el texto libre. */
  @IsOptional() @IsString() institucionId?: string;
  @IsOptional() @IsString() destinatario?: string;
  @IsString() @MinLength(3, { message: 'El asunto es obligatorio' }) asunto: string;
  @IsOptional() @IsString() referencia?: string;
  /** Oficio al que responde este documento (se vincula con el expediente original). */
  @IsOptional() @IsString() respondeAId?: string;
  @IsOptional() @IsString() registroExterno?: string;
  @IsOptional() @IsString() numeroExpediente?: string;
  @IsOptional() @IsString() proveido?: string;
  @IsOptional() @IsString() observacion?: string;
  /** Persona que firma el documento emitido. */
  @IsOptional() @IsString() firmadoPor?: string;
  @IsOptional() @IsEnum(PrioridadDocumento) prioridad?: PrioridadDocumento;
  /** Contacto para avisar al usuario externo cuando su trámite avance. */
  /** Vacío = quitar el dato de contacto. */
  @ValidateIf((_, v) => !!v) @IsEmail({}, { message: 'El correo de contacto no es válido' }) correoContacto?: string;
  @ValidateIf((_, v) => !!v) @Matches(TELEFONO, { message: 'El celular solo puede tener números, espacios y + - ( )' }) telefonoContacto?: string;
  /** Derivar a una oficina en el mismo paso del registro (lo usa Mesa de Partes). */
  @IsOptional() @IsString() derivarAAreaId?: string;
  @IsOptional() @IsString() indicaciones?: string;
  @IsOptional() @IsString() dispuestoPor?: string;
  @IsOptional() @IsString() oficioReferencia?: string;
  @IsOptional() @IsInt() @Min(0) @Max(60) plazoDias?: number;
  /** Confirma que se registre aunque exista un documento externo igual. */
  @IsOptional() @IsBoolean() forzar?: boolean;
}

export class ActualizarDocumentoDto {
  @IsOptional() @IsDateString() fechaDocumento?: string;
  @IsOptional() @IsDateString() fechaMesaPartes?: string;
  @IsOptional() @IsString() numeroDocumento?: string;
  @IsOptional() @IsString() remitente?: string;
  @IsOptional() @IsString() destinatario?: string;
  @IsOptional() @IsString() @MinLength(3) asunto?: string;
  @IsOptional() @IsString() referencia?: string;
  @IsOptional() @IsString() registroExterno?: string;
  @IsOptional() @IsString() numeroExpediente?: string;
  @IsOptional() @IsString() proveido?: string;
  @IsOptional() @IsString() observacion?: string;
  /** Persona que firma el documento emitido. */
  @IsOptional() @IsString() firmadoPor?: string;
  @IsOptional() @IsEnum(PrioridadDocumento) prioridad?: PrioridadDocumento;
  /** Vacío = quitar el dato de contacto. */
  @ValidateIf((_, v) => !!v) @IsEmail({}, { message: 'El correo de contacto no es válido' }) correoContacto?: string;
  @ValidateIf((_, v) => !!v) @Matches(TELEFONO, { message: 'El celular solo puede tener números, espacios y + - ( )' }) telefonoContacto?: string;
}

export class ListarDocumentosQuery {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsEnum(EstadoDocumento) estado?: EstadoDocumento;
  @IsOptional() @IsEnum(OrigenDocumento) origen?: OrigenDocumento;
  @IsOptional() @IsEnum(PrioridadDocumento) prioridad?: PrioridadDocumento;
  @IsOptional() @IsString() tipoDocumentoId?: string;
  @IsOptional() @IsString() areaId?: string;
  @IsOptional() @IsString() responsableId?: string;
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
  @IsOptional() @IsInt() @Min(2000) @Max(2100) anio?: number;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) limit?: number;
}

export class DerivarDto {
  @IsOptional() @IsString() aUsuarioId?: string;
  @IsOptional() @IsString() aAreaId?: string;
  @IsOptional() @IsString() indicaciones?: string;
  /** Jefatura que dispuso la derivación (proveído). */
  @IsOptional() @IsString() dispuestoPor?: string;
  /** Oficio que formaliza la derivación. */
  @IsOptional() @IsString() oficioReferencia?: string;
  /** Días hábiles para atender (sin sábados, domingos ni feriados). Por defecto 3. */
  @IsOptional() @IsInt() @Min(0) @Max(60) plazoDias?: number;
}

export class PasoCircuitoDto {
  @IsString() aAreaId: string;
  @IsOptional() @IsString() aUsuarioId?: string;
}

export class CircuitoDto {
  /** Oficinas por las que pasa el documento, en orden. */
  @IsArray() @ArrayMinSize(2, { message: 'Un circuito necesita al menos dos oficinas' }) @ArrayMaxSize(8)
  @ValidateNested({ each: true }) @Type(() => PasoCircuitoDto)
  pasos: PasoCircuitoDto[];
  @IsOptional() @IsString() indicaciones?: string;
  @IsOptional() @IsString() dispuestoPor?: string;
  @IsOptional() @IsString() oficioReferencia?: string;
  @IsOptional() @IsInt() @Min(0) @Max(60) plazoDias?: number;
}

export class AtenderDto {
  @IsString() @MinLength(3, { message: 'Escriba brevemente cómo se atendió' }) respuesta: string;
}

export class DevolverDto {
  @IsString() @MinLength(3, { message: 'Indique el motivo de la devolución' }) motivo: string;
}

export class ListoDto {
  @IsBoolean() listo: boolean;
}

export class RetirarDto {
  @IsString() @MinLength(5, { message: 'Indique el motivo para retirar la derivación (mínimo 5 caracteres)' }) motivo: string;
}

export class EntregaDto {
  @IsString() @MinLength(3, { message: 'Indique el nombre de quien recoge el documento' }) recogidoPor: string;
}

export class ReabrirDto {
  @IsString() @MinLength(5, { message: 'Indique el motivo para reabrir el documento (mínimo 5 caracteres)' }) motivo: string;
}

export class AnularDto {
  @IsString() @MinLength(5, { message: 'Indique el motivo de la anulación (mínimo 5 caracteres)' }) motivo: string;
}
