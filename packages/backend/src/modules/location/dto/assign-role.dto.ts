import { IsString, IsEnum } from 'class-validator';

export class AssignLocationRoleDto {
  @IsString()
  userId!: string;

  @IsEnum(['LOCATION_ADMIN', 'EMPLOYEE'])
  role!: string;
}
