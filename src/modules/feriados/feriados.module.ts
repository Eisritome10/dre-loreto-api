import { Module } from '@nestjs/common';
import { FeriadosController } from './feriados.controller';

@Module({ controllers: [FeriadosController] })
export class FeriadosModule {}
