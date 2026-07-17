import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Report } from './report.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';

class CreateReportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

@Controller('businesses/:businessId/report')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(
    @InjectRepository(Report) private readonly repo: Repository<Report>,
  ) {}

  @Post()
  report(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateReportDto,
  ) {
    return this.repo.save(
      this.repo.create({ reporterId: user.id, businessId, reason: dto.reason }),
    );
  }
}
