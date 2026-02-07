import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './modules/prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { BusinessModule } from './modules/business/business.module';
import { LocationModule } from './modules/location/location.module';
import { EmployeeModule } from './modules/employee/employee.module';
import { AbsenceModule } from './modules/absence/absence.module';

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
  ],
})
export class AppModule {}
