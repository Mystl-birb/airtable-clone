import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';

// The root module: lists every controller (and later, service) of the app
@Module({
  controllers: [HealthController],
})
export class AppModule {}