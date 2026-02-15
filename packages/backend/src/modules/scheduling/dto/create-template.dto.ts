import { IsUUID, IsString, MinLength } from 'class-validator';

export class CreateTemplateDto {
  @IsUUID()
  weekPlanId!: string;

  @IsString()
  @MinLength(1)
  name!: string;
}
