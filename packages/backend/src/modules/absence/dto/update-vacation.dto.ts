import { IsString, IsOptional, IsBoolean, Matches } from 'class-validator';

export class UpdateVacationDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate must be YYYY-MM-DD format' })
  @IsOptional()
  startDate?: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'endDate must be YYYY-MM-DD format' })
  @IsOptional()
  endDate?: string;

  @IsBoolean()
  @IsOptional()
  isHalfDayStart?: boolean;

  @IsBoolean()
  @IsOptional()
  isHalfDayEnd?: boolean;

  @IsString()
  @IsOptional()
  note?: string | null;
}
