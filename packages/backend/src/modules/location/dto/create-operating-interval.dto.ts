import { IsInt, IsString, Matches, IsOptional, IsNumber, IsBoolean, Min, Max } from 'class-validator';

export class CreateOperatingIntervalDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be in HH:mm format' })
  startTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be in HH:mm format' })
  endTime!: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  requiredPersonnel?: number;

  @IsBoolean()
  @IsOptional()
  isCritical?: boolean;
}
