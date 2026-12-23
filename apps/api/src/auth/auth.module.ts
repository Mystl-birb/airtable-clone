import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { SessionService } from './session.service';

// Everything about logging in. PrismaService comes from PrismaModule (global, imported in AppModule).
@Module({
  controllers: [AuthController],
  providers: [SessionService],
  exports: [SessionService],
})
export class AuthModule {}
