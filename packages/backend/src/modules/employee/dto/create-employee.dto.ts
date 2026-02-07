import { IsString, MinLength, MaxLength, IsOptional, IsNumber, IsBoolean, IsArray, IsUUID, IsEmail, Min } from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDeployableHours?: number;

  @IsBoolean()
  @IsOptional()
  canSubstitute?: boolean;

  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  locationIds?: string[];
}
