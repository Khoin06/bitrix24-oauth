import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  
  // Global validation
  app.useGlobalPipes(new ValidationPipe());
  
  // Enable CORS for Bitrix24
  app.enableCors();
  
  const port = process.env.PORT || 3000;
  await app.listen(port);
  
  logger.log(`🚀 OAuth Application is running on: http://localhost:${port}`);
  logger.log(`📋 Install URL: http://localhost:${port}/auth/install`);
  logger.log(`🔗 Token Info URL: http://localhost:${port}/auth/token-info`);
  logger.log(`🧪 Test Connection URL: http://localhost:${port}/auth/test-connection`);
}
bootstrap();