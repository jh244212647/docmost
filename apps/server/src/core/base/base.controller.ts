import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { AuthWorkspace } from '../../common/decorators/auth-workspace.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { ApiKeyScope } from '../../common/decorators/api-key-scope.decorator';
import { OAuthScope } from '../../common/decorators/oauth-scope.decorator';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { getPageTitle } from '../../common/helpers';
import { BaseService } from './base.service';
import { BaseItemKind } from '@docmost/db/repos/base/base.repo';
import {
  BaseIdDto,
  CreateBaseDto,
  CreatePropertyDto,
  CreateRowDto,
  CreateViewDto,
  DeleteRowsDto,
  PropertyIdDto,
  PublicFormDto,
  ReorderDto,
  ShareIdDto,
  SubmitFormDto,
  UpdatePropertyDto,
  UpdateRowDto,
  UpdateRowsDto,
  UpdateViewDto,
  ViewIdDto,
} from './dto/base.dto';

@UseGuards(JwtAuthGuard)
@Controller('bases')
export class BaseController {
  constructor(
    private readonly baseService: BaseService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('/create')
  @OAuthScope('write')
  async create(
    @Body() dto: CreateBaseDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    const base = await this.baseService.createBase(dto, user, workspace);

    this.auditService.log({
      event: AuditEvent.PAGE_CREATED,
      resourceType: AuditResource.PAGE,
      resourceId: base.id,
      spaceId: base.spaceId,
      changes: {
        after: { title: getPageTitle(base.title, true), spaceId: base.spaceId },
      },
    });

    return base;
  }

  @HttpCode(HttpStatus.OK)
  @Post('/convert')
  @OAuthScope('write')
  async convert(
    @Body() dto: BaseIdDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.convertPageToBase(dto, user, workspace);
  }

  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('/info')
  @OAuthScope('read')
  async info(@Body() dto: BaseIdDto, @AuthUser() user: User) {
    return this.baseService.getInfo(dto.pageId, user);
  }

  /** The bases the user may open, for a relation field to point at. */
  @ApiKeyScope('read')
  @HttpCode(HttpStatus.OK)
  @Post('/list')
  @OAuthScope('read')
  async list(@AuthUser() user: User, @AuthWorkspace() workspace: Workspace) {
    return this.baseService.listBases(user, workspace);
  }

  // ───────────────────────────── fields ─────────────────────────────

  @HttpCode(HttpStatus.OK)
  @Post('/properties/create')
  @OAuthScope('write')
  async createProperty(
    @Body() dto: CreatePropertyDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.createProperty(dto, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/properties/update')
  @OAuthScope('write')
  async updateProperty(
    @Body() dto: UpdatePropertyDto,
    @AuthUser() user: User,
  ) {
    return this.baseService.updateProperty(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/properties/delete')
  @OAuthScope('write')
  async deleteProperty(
    @Body() dto: PropertyIdDto,
    @AuthUser() user: User,
  ) {
    return this.baseService.deleteProperty(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/properties/reorder')
  @OAuthScope('write')
  async reorderProperty(@Body() dto: ReorderDto, @AuthUser() user: User) {
    return this.baseService.reorder('property', dto, user);
  }

  // ───────────────────────────── records ─────────────────────────────

  @HttpCode(HttpStatus.OK)
  @Post('/rows/create')
  @OAuthScope('write')
  async createRow(
    @Body() dto: CreateRowDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.createRow(dto, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/rows/update')
  @OAuthScope('write')
  async updateRow(@Body() dto: UpdateRowDto, @AuthUser() user: User) {
    return this.baseService.updateRow(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/rows/update-many')
  @OAuthScope('write')
  async updateRows(@Body() dto: UpdateRowsDto, @AuthUser() user: User) {
    return this.baseService.updateRows(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/rows/delete')
  @OAuthScope('write')
  async deleteRows(@Body() dto: DeleteRowsDto, @AuthUser() user: User) {
    return this.baseService.deleteRows(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/rows/reorder')
  @OAuthScope('write')
  async reorderRow(@Body() dto: ReorderDto, @AuthUser() user: User) {
    return this.baseService.reorder('row', dto, user);
  }

  // ───────────────────────────── views ─────────────────────────────

  @HttpCode(HttpStatus.OK)
  @Post('/views/create')
  @OAuthScope('write')
  async createView(
    @Body() dto: CreateViewDto,
    @AuthUser() user: User,
    @AuthWorkspace() workspace: Workspace,
  ) {
    return this.baseService.createView(dto, user, workspace);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/views/update')
  @OAuthScope('write')
  async updateView(@Body() dto: UpdateViewDto, @AuthUser() user: User) {
    return this.baseService.updateView(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/views/delete')
  @OAuthScope('write')
  async deleteView(@Body() dto: ViewIdDto, @AuthUser() user: User) {
    return this.baseService.deleteView(dto, user);
  }

  // ───────────────────────────── shares ─────────────────────────────

  // The rows hold the public link of each shared form, so a read-only API
  // key does not get them.
  @ApiKeyScope('write')
  @HttpCode(HttpStatus.OK)
  @Post('/shares/list')
  @OAuthScope('read')
  async listShares(@Body() dto: BaseIdDto, @AuthUser() user: User) {
    return this.baseService.listShares(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/shares/create')
  @OAuthScope('write')
  async createShare(@Body() dto: ViewIdDto, @AuthUser() user: User) {
    return this.baseService.createShare(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/shares/delete')
  @OAuthScope('write')
  async deleteShare(@Body() dto: ShareIdDto, @AuthUser() user: User) {
    return this.baseService.deleteShare(dto, user);
  }

  /** The form behind a share key, for whoever opens the link. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('/public/info')
  async publicForm(@Body() dto: PublicFormDto) {
    return this.baseService.getPublicForm(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('/public/submit')
  async submitForm(@Body() dto: SubmitFormDto, @Ip() address: string) {
    return this.baseService.submitPublicForm(dto, address || 'unknown');
  }

  @HttpCode(HttpStatus.OK)
  @Post('/views/reorder')
  @OAuthScope('write')
  async reorderView(@Body() dto: ReorderDto, @AuthUser() user: User) {
    return this.baseService.reorder('view' satisfies BaseItemKind, dto, user);
  }
}
