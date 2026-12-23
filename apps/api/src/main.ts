import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

// Entry point: build the app from the root module and start the HTTP server
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api'); // every route starts with /api, e.g. GET /api/health
  const port = process.env.PORT ?? 4000; // Railway gives PORT; locally it's 4000
  await app.listen(port);
  console.log(`API running on http://localhost:${port}/api`);
}
bootstrap();