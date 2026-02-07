import { IsString, MinLength, MaxLength, IsBoolean, IsOptional } from 'class-validator';

export class UpdateBusinessDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @IsOptional()
  name?: string;

  @IsBoolean()
  @IsOptional()
  crossBusinessVisibility?: boolean;
}
