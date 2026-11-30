import { Module } from '@nestjs/common';
import { NumeracionController } from './numeracion.controller';
import { NumeracionService } from './numeracion.service';

@Module({ controllers: [NumeracionController], providers: [NumeracionService] })
export class NumeracionModule {}
