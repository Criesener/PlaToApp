import { IsDateString, IsBoolean, IsString, IsOptional, IsArray, ValidateNested, IsNumber, Min, Matches } from 'class-validator';
import { Type } from 'class-transformer';

class ExceptionIntervalDto {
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

export class CreateExceptionDto {
  @IsDateString()
  date!: string;

  @IsBoolean()
  isClosed!: boolean;

  @IsString()
  @IsOptional()
  note?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExceptionIntervalDto)
  @IsOptional()
  intervals?: ExceptionIntervalDto[];
}
