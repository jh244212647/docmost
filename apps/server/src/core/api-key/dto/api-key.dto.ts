import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export type ApiKeyScope = 'read' | 'write';

export class CreateApiKeyDto {
  // Trimmed first, so a name of spaces fails the length check below.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  // A read key can only reach read routes; a write key reaches both.
  @IsOptional()
  @IsIn(['read', 'write'])
  scope?: ApiKeyScope;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  expiresInDays?: number;
}

export class RevokeApiKeyDto {
  @IsUUID()
  apiKeyId: string;
}
