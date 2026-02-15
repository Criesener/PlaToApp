import { IsString, IsInt, Min, Max, IsArray, IsUUID, MinLength, Matches } from 'class-validator';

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

  @IsArray()
  @IsUUID('4', { each: true })
  participantIds!: string[];
}
