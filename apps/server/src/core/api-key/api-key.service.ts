import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiKeyRepo,
  ApiKeyWithCreator,
} from '@docmost/db/repos/api-key/api-key.repo';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { WorkspaceRepo } from '@docmost/db/repos/workspace/workspace.repo';
import { ApiKey, User, Workspace } from '@docmost/db/types/entity.types';
import { isUserDisabled } from '../../common/helpers';
import { TokenService } from '../auth/services/token.service';
import { JwtApiKeyPayload } from '../auth/dto/jwt-payload';
import WorkspaceAbilityFactory from '../casl/abilities/workspace-ability.factory';
import {
  WorkspaceCaslAction,
  WorkspaceCaslSubject,
} from '../casl/interfaces/workspace-ability.type';
import { CreateApiKeyDto } from './dto/api-key.dto';

export const API_KEY_DEFAULT_EXPIRY_DAYS = 90;
export const API_KEY_MAX_EXPIRY_DAYS = 365;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ApiKeyService {
  constructor(
    private readonly apiKeyRepo: ApiKeyRepo,
    private readonly userRepo: UserRepo,
    private readonly workspaceRepo: WorkspaceRepo,
    private readonly tokenService: TokenService,
    private readonly workspaceAbility: WorkspaceAbilityFactory,
  ) {}

  /**
   * Issues a key for the caller. The key acts with the caller's own
   * permissions; the token is returned once and is not stored.
   */
  async create(
    user: User,
    workspace: Workspace,
    dto: CreateApiKeyDto,
  ): Promise<{ apiKey: ApiKey; token: string }> {
    const ability = this.workspaceAbility.createForUser(user, workspace);
    if (
      ability.cannot(WorkspaceCaslAction.Create, WorkspaceCaslSubject.API)
    ) {
      throw new ForbiddenException();
    }

    const days = Math.min(
      Math.max(
        Math.trunc(dto.expiresInDays ?? API_KEY_DEFAULT_EXPIRY_DAYS),
        1,
      ),
      API_KEY_MAX_EXPIRY_DAYS,
    );
    const scopes = dto.scope === 'write' ? ['read', 'write'] : ['read'];

    const apiKey = await this.apiKeyRepo.insert({
      name: dto.name.trim(),
      creatorId: user.id,
      workspaceId: workspace.id,
      scopes,
      expiresAt: new Date(Date.now() + days * DAY_IN_MS),
    });

    const token = await this.tokenService.generateApiToken({
      apiKeyId: apiKey.id,
      user,
      workspaceId: workspace.id,
      expiresIn: `${days}d`,
    });

    return { apiKey, token };
  }

  /** Admins see every key of the workspace, everyone else only their own. */
  async list(user: User, workspace: Workspace): Promise<ApiKeyWithCreator[]> {
    const canManage = this.canManage(user, workspace);
    return this.apiKeyRepo.findActiveByWorkspace(
      workspace.id,
      canManage ? undefined : user.id,
    );
  }

  async revoke(
    user: User,
    workspace: Workspace,
    apiKeyId: string,
  ): Promise<void> {
    const apiKey = await this.apiKeyRepo.findActiveById(apiKeyId);
    if (!apiKey || apiKey.workspaceId !== workspace.id) {
      throw new NotFoundException('API key not found');
    }
    if (apiKey.creatorId !== user.id && !this.canManage(user, workspace)) {
      throw new ForbiddenException();
    }
    await this.apiKeyRepo.softDelete(apiKey.id, workspace.id);
  }

  /**
   * Resolves a signed api_key token to its user, workspace and scopes.
   * The token itself is a JWT signed with the app secret; this check is what
   * makes a key revocable and expiring.
   */
  async validateToken(payload: JwtApiKeyPayload) {
    const apiKey = await this.apiKeyRepo.findActiveById(payload.apiKeyId);
    if (
      !apiKey ||
      apiKey.workspaceId !== payload.workspaceId ||
      apiKey.creatorId !== payload.sub
    ) {
      throw new UnauthorizedException('Invalid API key');
    }
    if (apiKey.expiresAt && apiKey.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('API key expired');
    }

    const user = await this.userRepo.findById(
      payload.sub,
      payload.workspaceId,
      { includeTimezone: true },
    );
    if (!user || isUserDisabled(user)) {
      throw new UnauthorizedException();
    }

    const workspace = await this.workspaceRepo.findById(payload.workspaceId);
    if (!workspace) {
      throw new UnauthorizedException();
    }

    // usage tracking must never fail a request
    this.apiKeyRepo.touchLastUsed(apiKey.id).catch(() => undefined);

    return {
      user,
      workspace,
      apiKey: { id: apiKey.id, scopes: apiKey.scopes as string[] },
    };
  }

  private canManage(user: User, workspace: Workspace): boolean {
    return this.workspaceAbility
      .createForUser(user, workspace)
      .can(WorkspaceCaslAction.Manage, WorkspaceCaslSubject.API);
  }
}
