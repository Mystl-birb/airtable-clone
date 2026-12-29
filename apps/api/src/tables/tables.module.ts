import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TablesController } from './tables.controller';
import { ViewsController } from './views.controller';
import { ImportsController } from './imports.controller';
import { ImportStore } from './csv-import';
import { AttachmentsController } from './attachments.controller';

// Tables, fields and records (lesson 26), their views (lesson 30b) and the CSV import (lesson 33c). AuthModule is
// imported for SessionService, like BasesModule. providers = classes Nest creates ONCE and hands to every controller
// that asks for them in its constructor: both import routes get the same ImportStore.
@Module({
  imports: [AuthModule],
  controllers: [TablesController, ViewsController, ImportsController, AttachmentsController],
  providers: [ImportStore],
})
export class TablesModule {}