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
import { ApiKeyService } from './api-key.service';
import { CreateApiKeyDto, RevokeApiKeyDto } from './dto/api-key.dto';

// Managing keys needs an interactive session: a key must never be able to
// issue or list keys, whatever its scope.
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @HttpCode(HttpStatus.OK)
  @Post('/create')
  async create(
    @Body() dto: CreateApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const { apiKey, token } = await this.apiKeyService.create(
      user,
      workspace,
      dto,
    );
    return {
      id: apiKey.id,
      name: apiKey.name,
      scopes: apiKey.scopes,
      createdAt: apiKey.createdAt,
      expiresAt: apiKey.expiresAt,
      token,
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const apiKeys = await this.apiKeyService.list(user, workspace);
    return {
      items: apiKeys.map((apiKey) => ({
        id: apiKey.id,
        name: apiKey.name,
        scopes: apiKey.scopes,
        createdAt: apiKey.createdAt,
        expiresAt: apiKey.expiresAt,
        lastUsedAt: apiKey.lastUsedAt,
        creator: apiKey.creator,
      })),
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('/revoke')
  async revoke(
    @Body() dto: RevokeApiKeyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    await this.apiKeyService.revoke(user, workspace, dto.apiKeyId);
  }
}
