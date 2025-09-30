import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { BitrixModule } from '../bitrix/bitrix.module';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule,
    BitrixModule,
  ],
  controllers: [AuthController],
})
export class AuthModule {}