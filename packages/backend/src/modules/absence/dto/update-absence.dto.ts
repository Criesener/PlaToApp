import { IsString, IsUUID, IsOptional, IsBoolean, Matches } from 'class-validator';

export class UpdateAbsenceDto {
  @IsUUID()
  @IsOptional()
  absenceTypeId?: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'startDate must be YYYY-MM-DD format' })
  @IsOptional()
  startDate?: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'startTime must be HH:mm format' })
  @IsOptional()
  startTime?: string | null;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'endDate must be YYYY-MM-DD format' })
  @IsOptional()
  endDate?: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'endTime must be HH:mm format' })
  @IsOptional()
  endTime?: string | null;

  @IsBoolean()
  @IsOptional()
  isHalfDay?: boolean;

  @IsString()
  @IsOptional()
  note?: string | null;
}
