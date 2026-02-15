import { IsString, IsInt, Min, Max, IsArray, IsUUID, IsOptional, IsBoolean, MinLength, Matches, IsDateString } from 'class-validator';

export class UpdateMeetingDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  recurrenceWeeks?: number;

  @IsOptional()
  @IsDateString()
  anchorDate?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  participantIds?: string[];
}
