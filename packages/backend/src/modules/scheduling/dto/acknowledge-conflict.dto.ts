import { IsBoolean, IsOptional } from 'class-validator';

export class AcknowledgeConflictDto {
  @IsBoolean()
  @IsOptional()
  acknowledge?: boolean;
}
