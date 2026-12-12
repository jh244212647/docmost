import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  BASE_PROPERTY_TYPES,
  BASE_VIEW_TYPES,
  MAX_NAME_LENGTH,
} from '../base.types';

export class BaseIdDto {
  @IsString()
  @IsNotEmpty()
  pageId: string;

  /** Language for the default field and view names (convert only). */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  /** The view a new base opens with (convert only). */
  @IsOptional()
  @IsIn(BASE_VIEW_TYPES)
  viewType?: string;
}

export class CreateBaseDto {
  /** The page the base is created under; its space is used when none is given. */
  @IsOptional()
  @IsString()
  parentPageId?: string;

  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  /** Language for the default field and view names. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  /** The view the new base opens with. */
  @IsOptional()
  @IsIn(BASE_VIEW_TYPES)
  viewType?: string;
}

export class CreatePropertyDto extends BaseIdDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NAME_LENGTH)
  name: string;

  @IsIn(BASE_PROPERTY_TYPES)
  type: string;

  @IsOptional()
  @IsObject()
  typeOptions?: Record<string, unknown>;

  /** Place the new field next to this one; at the end when omitted. */
  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsIn(['before', 'after'])
  position?: 'before' | 'after';
}

export class UpdatePropertyDto extends BaseIdDto {
  @IsString()
  @IsNotEmpty()
  propertyId: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  name?: string;

  @IsOptional()
  @IsIn(BASE_PROPERTY_TYPES)
  type?: string;

  @IsOptional()
  @IsObject()
  typeOptions?: Record<string, unknown>;

  @IsOptional()
  @IsIn([true])
  isPrimary?: true;
}

export class PropertyIdDto extends BaseIdDto {
  @IsString()
  @IsNotEmpty()
  propertyId: string;
}

export class ReorderDto extends BaseIdDto {
  /** The field, record or view being moved. */
  @IsString()
  @IsNotEmpty()
  id: string;

  /** The one it is moved next to; to the end when omitted. */
  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsIn(['before', 'after'])
  position?: 'before' | 'after';
}

export class CreateRowDto extends BaseIdDto {
  @IsOptional()
  @IsObject()
  cells?: Record<string, unknown>;

  /** Place the new record next to this one; at the end when omitted. */
  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsIn(['before', 'after'])
  position?: 'before' | 'after';
}

export class UpdateRowDto extends BaseIdDto {
  @IsUUID()
  rowId: string;

  /** Field id → value; `null` or an empty value clears the cell. */
  @IsObject()
  cells: Record<string, unknown>;
}

export class UpdateRowsDto extends BaseIdDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  updates: Array<{ rowId: string; cells: Record<string, unknown> }>;
}

export class DeleteRowsDto extends BaseIdDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  rowIds: string[];
}

export class CreateViewDto extends BaseIdDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NAME_LENGTH)
  name: string;

  @IsIn(BASE_VIEW_TYPES)
  type: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class UpdateViewDto extends BaseIdDto {
  @IsUUID()
  viewId: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LENGTH)
  name?: string;

  @IsOptional()
  @IsIn(BASE_VIEW_TYPES)
  type?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class ViewIdDto extends BaseIdDto {
  @IsUUID()
  viewId: string;
}

export class ShareIdDto extends BaseIdDto {
  @IsUUID()
  shareId: string;
}

/** The key of a shared form; it is all a visitor has. */
export class PublicFormDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  key: string;
}

export class SubmitFormDto extends PublicFormDto {
  @IsObject()
  cells: Record<string, unknown>;
}
