import { IsString, MinLength, MaxLength, IsBoolean, IsOptional } from 'class-validator';

export class CreateBusinessDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsBoolean()
  @IsOptional()
  crossBusinessVisibility?: boolean;
}
