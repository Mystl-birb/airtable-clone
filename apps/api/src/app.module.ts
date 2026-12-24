import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { BasesModule } from './bases/bases.module';
import { HealthController } from './health/health.controller';

// The root module: lists every module and controller of the app
@Module({
  imports: [PrismaModule, AuthModule, BasesModule],
  controllers: [HealthController],
})
export class AppModule {}