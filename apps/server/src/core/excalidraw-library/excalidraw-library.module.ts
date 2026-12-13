import { Module } from '@nestjs/common';
import { ExcalidrawLibraryController } from './excalidraw-library.controller';
import { ExcalidrawLibraryService } from './excalidraw-library.service';

/** The shape library the whiteboard shares across a workspace. */
@Module({
  controllers: [ExcalidrawLibraryController],
  providers: [ExcalidrawLibraryService],
  exports: [ExcalidrawLibraryService],
})
export class ExcalidrawLibraryModule {}
