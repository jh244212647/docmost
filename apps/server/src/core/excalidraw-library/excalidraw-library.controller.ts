import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { RequireSessionAuth } from '../../common/decorators/require-session-auth.decorator';
import { ExcalidrawLibraryService } from './excalidraw-library.service';
import { SaveExcalidrawLibraryDto } from './dto/excalidraw-library.dto';

// The library is shared by everyone in the workspace, so it is changed from
// an interactive session only, never through an API key.
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('excalidraw-library')
export class ExcalidrawLibraryController {
  constructor(private readonly libraryService: ExcalidrawLibraryService) {}

  @HttpCode(HttpStatus.OK)
  @Post('/get')
  async get(@AuthWorkspace() workspace: Workspace) {
    return this.libraryService.get(workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/save')
  async save(
    @Body() dto: SaveExcalidrawLibraryDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.libraryService.save(workspace, user, dto);
  }
}
