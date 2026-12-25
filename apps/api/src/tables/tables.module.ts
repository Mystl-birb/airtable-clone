import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TablesController } from './tables.controller';
import { ViewsController } from './views.controller';

// Tables, fields and records (lesson 26), and their views (lesson 30b). AuthModule is imported for SessionService,
// like BasesModule.
@Module({
  imports: [AuthModule],
  controllers: [TablesController, ViewsController],
})
export class TablesModule {}