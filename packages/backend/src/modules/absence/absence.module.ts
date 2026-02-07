import { Module } from '@nestjs/common';
import { AbsenceService } from './absence.service';
import { AbsenceTypeController, AbsenceController, VacationController } from './absence.controller';

@Module({
  controllers: [AbsenceTypeController, AbsenceController, VacationController],
  providers: [AbsenceService],
  exports: [AbsenceService],
})
export class AbsenceModule {}
