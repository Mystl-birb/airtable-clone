import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TablesController } from './tables.controller';

// Tables, fields and records (lesson 26). AuthModule is imported for SessionService, like BasesModule.
@Module({
  imports: [AuthModule],
  controllers: [TablesController],
})
export class TablesModule {}