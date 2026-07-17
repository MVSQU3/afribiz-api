import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from '../businesses/entities/business.entity';
import { User } from '../users/user.entity';
import { Report } from '../reports/report.entity';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { ReportsController } from '../reports/reports.controller';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Business, User, Report]),
    AuthModule,
    UsersModule,
  ],
  providers: [AdminService],
  controllers: [AdminController, ReportsController],
})
export class AdminModule {}
