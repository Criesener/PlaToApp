import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './modules/prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { BusinessModule } from './modules/business/business.module';
import { LocationModule } from './modules/location/location.module';
import { EmployeeModule } from './modules/employee/employee.module';
import { AbsenceModule } from './modules/absence/absence.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { AuditModule } from './modules/audit/audit.module';
import { ProfileModule } from './modules/profile/profile.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    UsersModule,
    BusinessModule,
    LocationModule,
    EmployeeModule,
    AbsenceModule,
    SchedulingModule,
    AuditModule,
    ProfileModule,
  ],
})
export class AppModule {}
