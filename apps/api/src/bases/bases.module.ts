import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BasesController } from './bases.controller';

// Everything about bases. AuthModule is imported for SessionService (who is logged in?).
@Module({
  imports: [AuthModule],
  controllers: [BasesController],
})
export class BasesModule {}