import { IsString, IsInt, Min, Max, IsArray, IsUUID, MinLength, Matches, IsOptional, IsDateString } from 'class-validator';

export class CreateMeetingDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  recurrenceWeeks?: number; // 1=weekly (default), 2=biweekly, 3=every 3 weeks, 4=every 4 weeks

  @IsOptional()
  @IsDateString()
  anchorDate?: string; // Reference date (ISO string) for calculating cadence; defaults to now

  @IsArray()
  @IsUUID('4', { each: true })
  participantIds!: string[];
}
