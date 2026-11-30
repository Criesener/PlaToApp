import { IsString, MinLength, MaxLength, IsOptional, IsEnum, IsNumber, Min, IsBoolean } from 'class-validator';

export class UpdateLocationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsEnum(['PUBLIC', 'INTERNAL', 'PRIVATE'])
  @IsOptional()
  visibility?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  maxDeploymentHoursPerDay?: number | null;

  @IsNumber()
  @Min(1)
  @IsOptional()
  maxDeploymentsPerDay?: number;

  @IsBoolean()
  @IsOptional()
  requireConnectedShifts?: boolean;

  @IsEnum(['MONDAY', 'SUNDAY'])
  @IsOptional()
  weekStartDay?: string;
}
