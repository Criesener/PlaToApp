import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateWeekPlanDto {
  @IsBoolean()
  @IsOptional()
  isReleased?: boolean;

  @IsBoolean()
  @IsOptional()
  isPubliclyShared?: boolean;
}
