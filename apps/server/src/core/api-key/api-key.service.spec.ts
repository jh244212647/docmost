import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '../../common/helpers/types/permission';
import WorkspaceAbilityFactory from '../casl/abilities/workspace-ability.factory';
import {
  API_KEY_DEFAULT_EXPIRY_DAYS,
  API_KEY_MAX_EXPIRY_DAYS,
  ApiKeyService,
} from './api-key.service';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const WORKSPACE = { id: 'ws_1' } as any;
const MEMBER = { id: 'user_1', role: UserRole.MEMBER } as any;
const ADMIN = { id: 'admin_1', role: UserRole.ADMIN } as any;

function createService(ability?: { can: () => boolean; cannot: () => boolean }) {
  const apiKeyRepo = {
    insert: jest.fn(async (values: any) => ({
      id: 'key_1',
      createdAt: new Date(),
      lastUsedAt: null,
      deletedAt: null,
      ...values,
    })),
    findActiveById: jest.fn(),
    findActiveByWorkspace: jest.fn(async () => []),
    softDelete: jest.fn(async () => ({ id: 'key_1' })),
    touchLastUsed: jest.fn(async () => undefined),
  };
  const userRepo = { findById: jest.fn() };
  const workspaceRepo = { findById: jest.fn(async () => WORKSPACE) };
  const tokenService = { generateApiToken: jest.fn(async () => 'token_1') };
  const workspaceAbility = ability
    ? { createForUser: () => ability }
    : new WorkspaceAbilityFactory();

  const service = new ApiKeyService(
    apiKeyRepo as any,
    userRepo as any,
    workspaceRepo as any,
    tokenService as any,
    workspaceAbility as any,
  );

  return { service, apiKeyRepo, userRepo, workspaceRepo, tokenService };
}

describe('ApiKeyService.create', () => {
  it('issues a read-only key with the default lifetime', async () => {
    const { service, apiKeyRepo, tokenService } = createService();

    const { apiKey, token } = await service.create(MEMBER, WORKSPACE, {
      name: '  my script  ',
    });

    expect(token).toBe('token_1');
    expect(apiKeyRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'my script',
        creatorId: MEMBER.id,
        workspaceId: WORKSPACE.id,
        scopes: ['read'],
      }),
    );
    expect(apiKey.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + (API_KEY_DEFAULT_EXPIRY_DAYS - 1) * DAY_IN_MS,
    );
    expect(tokenService.generateApiToken).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKeyId: 'key_1',
        workspaceId: WORKSPACE.id,
        expiresIn: `${API_KEY_DEFAULT_EXPIRY_DAYS}d`,
      }),
    );
  });

  it('gives a write key both scopes', async () => {
    const { service, apiKeyRepo } = createService();

    await service.create(ADMIN, WORKSPACE, { name: 'k', scope: 'write' });

    expect(apiKeyRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ scopes: ['read', 'write'] }),
    );
  });

  it('caps the lifetime at the maximum', async () => {
    const { service, apiKeyRepo, tokenService } = createService();

    await service.create(MEMBER, WORKSPACE, {
      name: 'k',
      expiresInDays: 5000,
    });

    const { expiresAt } = apiKeyRepo.insert.mock.calls[0][0];
    expect(expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + API_KEY_MAX_EXPIRY_DAYS * DAY_IN_MS,
    );
    expect(tokenService.generateApiToken).toHaveBeenCalledWith(
      expect.objectContaining({
        expiresIn: `${API_KEY_MAX_EXPIRY_DAYS}d`,
      }),
    );
  });

  it('refuses a user who may not create keys', async () => {
    const { service, apiKeyRepo } = createService({
      can: () => false,
      cannot: () => true,
    });

    await expect(
      service.create(MEMBER, WORKSPACE, { name: 'k' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(apiKeyRepo.insert).not.toHaveBeenCalled();
  });
});

describe('ApiKeyService.list', () => {
  it('shows an admin every key of the workspace', async () => {
    const { service, apiKeyRepo } = createService();

    await service.list(ADMIN, WORKSPACE);

    expect(apiKeyRepo.findActiveByWorkspace).toHaveBeenCalledWith(
      WORKSPACE.id,
      undefined,
    );
  });

  it('shows a member only their own keys', async () => {
    const { service, apiKeyRepo } = createService();

    await service.list(MEMBER, WORKSPACE);

    expect(apiKeyRepo.findActiveByWorkspace).toHaveBeenCalledWith(
      WORKSPACE.id,
      MEMBER.id,
    );
  });
});

describe('ApiKeyService.revoke', () => {
  const ownKey = { id: 'key_1', creatorId: MEMBER.id, workspaceId: 'ws_1' };

  it('lets a member revoke their own key', async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(ownKey);

    await service.revoke(MEMBER, WORKSPACE, 'key_1');

    expect(apiKeyRepo.softDelete).toHaveBeenCalledWith('key_1', 'ws_1');
  });

  it("forbids revoking someone else's key without the manage right", async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue({
      ...ownKey,
      creatorId: 'someone_else',
    });

    await expect(
      service.revoke(MEMBER, WORKSPACE, 'key_1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(apiKeyRepo.softDelete).not.toHaveBeenCalled();
  });

  it('lets an admin revoke any key', async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue({
      ...ownKey,
      creatorId: 'someone_else',
    });

    await service.revoke(ADMIN, WORKSPACE, 'key_1');

    expect(apiKeyRepo.softDelete).toHaveBeenCalledWith('key_1', 'ws_1');
  });

  it('does not find a revoked or foreign key', async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(undefined);

    await expect(
      service.revoke(ADMIN, WORKSPACE, 'key_1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    apiKeyRepo.findActiveById.mockResolvedValue({
      ...ownKey,
      workspaceId: 'other_ws',
    });
    await expect(
      service.revoke(ADMIN, WORKSPACE, 'key_1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ApiKeyService.validateToken', () => {
  const payload = {
    sub: MEMBER.id,
    workspaceId: WORKSPACE.id,
    apiKeyId: 'key_1',
    type: 'api_key' as const,
  };
  const activeKey = {
    id: 'key_1',
    creatorId: MEMBER.id,
    workspaceId: WORKSPACE.id,
    scopes: ['read', 'write'],
    expiresAt: new Date(Date.now() + DAY_IN_MS),
  };

  it('resolves the key to its user, workspace and scopes', async () => {
    const { service, apiKeyRepo, userRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(activeKey);
    userRepo.findById.mockResolvedValue(MEMBER);

    const result = await service.validateToken(payload);

    expect(result).toEqual({
      user: MEMBER,
      workspace: WORKSPACE,
      apiKey: { id: 'key_1', scopes: ['read', 'write'] },
    });
    expect(apiKeyRepo.touchLastUsed).toHaveBeenCalledWith('key_1');
  });

  it('rejects a revoked or unknown key', async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(undefined);

    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a key that belongs to another workspace or user', async () => {
    const { service, apiKeyRepo } = createService();

    apiKeyRepo.findActiveById.mockResolvedValue({
      ...activeKey,
      workspaceId: 'other_ws',
    });
    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    apiKeyRepo.findActiveById.mockResolvedValue({
      ...activeKey,
      creatorId: 'someone_else',
    });
    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an expired key', async () => {
    const { service, apiKeyRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue({
      ...activeKey,
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(service.validateToken(payload)).rejects.toThrow(
      'API key expired',
    );
  });

  it('rejects a key whose user is gone or deactivated', async () => {
    const { service, apiKeyRepo, userRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(activeKey);

    userRepo.findById.mockResolvedValue(undefined);
    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    userRepo.findById.mockResolvedValue({
      ...MEMBER,
      deactivatedAt: new Date(),
    });
    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a key whose workspace is gone', async () => {
    const { service, apiKeyRepo, userRepo, workspaceRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(activeKey);
    userRepo.findById.mockResolvedValue(MEMBER);
    workspaceRepo.findById.mockResolvedValue(undefined);

    await expect(service.validateToken(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('still authenticates when usage tracking fails', async () => {
    const { service, apiKeyRepo, userRepo } = createService();
    apiKeyRepo.findActiveById.mockResolvedValue(activeKey);
    apiKeyRepo.touchLastUsed.mockRejectedValue(new Error('db down'));
    userRepo.findById.mockResolvedValue(MEMBER);

    await expect(service.validateToken(payload)).resolves.toMatchObject({
      apiKey: { id: 'key_1' },
    });
  });
});
