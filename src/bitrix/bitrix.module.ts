import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { BitrixService } from './bitrix.service';
import { Token } from '../database/token.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Token]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  providers: [BitrixService],
  exports: [BitrixService],
})
export class BitrixModule {}