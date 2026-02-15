import { IsUUID, IsDateString } from 'class-validator';

export class CopyWeekPlanDto {
  @IsUUID()
  sourceWeekPlanId!: string;

  @IsDateString()
  targetWeekStartDate!: string;
}
