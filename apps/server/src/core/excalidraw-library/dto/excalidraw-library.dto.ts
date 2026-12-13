import { ArrayMaxSize, IsArray, IsInt, Min } from 'class-validator';

export class SaveExcalidrawLibraryDto {
  /** The library items, as the whiteboard's editor holds them. */
  @IsArray()
  @ArrayMaxSize(2000)
  library: unknown[];

  /** The version the writer last read; a newer one means someone else saved. */
  @IsInt()
  @Min(0)
  version: number;
}
