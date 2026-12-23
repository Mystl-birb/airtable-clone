import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';

// The root module: lists every module and controller of the app
@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}