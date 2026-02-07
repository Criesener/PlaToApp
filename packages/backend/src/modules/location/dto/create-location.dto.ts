import { IsString, MinLength, MaxLength, IsOptional, IsEnum, IsNumber, IsBoolean, IsUUID, Min } from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsUUID()
  businessId!: string;

  @IsEnum(['PUBLIC', 'INTERNAL', 'PRIVATE'])
  @IsOptional()
  visibility?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDeploymentHoursPerDay?: number;

  @IsNumber()
  @Min(1)
  @IsOptional()
  maxDeploymentsPerDay?: number;

  @IsBoolean()
  @IsOptional()
  isCritical?: boolean;

  @IsEnum(['MONDAY', 'SUNDAY'])
  @IsOptional()
  weekStartDay?: string;
}
