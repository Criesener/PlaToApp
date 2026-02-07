import { IsString, MinLength, MaxLength, IsOptional, IsNumber, IsBoolean, IsEmail, Min } from 'class-validator';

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

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDeployableHours?: number | null;

  @IsBoolean()
  @IsOptional()
  canSubstitute?: boolean;
}
