import { IsUUID, IsDateString } from 'class-validator';

export class CreateWeekPlanDto {
  @IsUUID()
  locationId!: string;

  @IsDateString()
  weekStartDate!: string;
}
