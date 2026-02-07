import { IsUUID, IsOptional } from 'class-validator';

export class AssignSlotDto {
  @IsUUID()
  @IsOptional()
  employeeId!: string | null;
}
