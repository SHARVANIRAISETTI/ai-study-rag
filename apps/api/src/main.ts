import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: false });
  app.enableShutdownHooks();
  const port = parseInt(process.env.PORT ?? '3000', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  await app.listen(port, '127.0.0.1');
  Logger.log('Study API listening on http://127.0.0.1:' + port, 'Bootstrap');
}
bootstrap().catch(error => { console.error(error); process.exit(1); });
