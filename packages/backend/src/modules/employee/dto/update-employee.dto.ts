import { IsString, MinLength, MaxLength, IsOptional, IsBoolean, IsEmail } from 'class-validator';

export class UpdateEmployeeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @IsOptional()
  firstName?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsOptional()
  email?: string | null;

  @IsBoolean()
  @IsOptional()
  canSubstitute?: boolean;
}
