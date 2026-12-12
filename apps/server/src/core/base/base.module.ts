import { Module } from '@nestjs/common';
import { BaseController } from './base.controller';
import { BaseService } from './base.service';
import { PageModule } from '../page/page.module';

/**
 * The community multi-dimensional table, built on the `base_*` tables.
 *
 * This is the open-source implementation. If the enterprise edition is ever
 * installed it brings its own `BaseModule` under `src/ee`; remove this module
 * from `core.module.ts` before enabling that, so two controllers do not answer
 * on `/api/bases`.
 */
@Module({
  controllers: [BaseController],
  providers: [BaseService],
  exports: [BaseService],
  imports: [PageModule],
})
export class BaseModule {}
