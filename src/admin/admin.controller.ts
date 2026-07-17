import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateBusinessDto } from '../businesses/dto/create-business.dto';
import { SUPPORTED_COUNTRIES } from '../auth/dto/register.dto';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../users/user.entity';
import { ReportStatus } from '../reports/report.entity';

class SeedSellerDto {
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsIn(SUPPORTED_COUNTRIES)
  country: string;
}

class SeedListingDto {
  @IsObject()
  @ValidateNested()
  @Type(() => SeedSellerDto)
  seller: SeedSellerDto;

  @IsObject()
  @ValidateNested()
  @Type(() => CreateBusinessDto)
  business: CreateBusinessDto;
}

class RejectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('businesses/pending')
  pending() {
    return this.admin.pendingBusinesses();
  }

  @Post('businesses/:id/approve')
  @HttpCode(200)
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.approve(id);
  }

  @Post('businesses/:id/reject')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto) {
    return this.admin.reject(id, dto.reason);
  }

  @Post('seed-listing')
  seedListing(@Body() dto: SeedListingDto) {
    return this.admin.seedListing(dto);
  }

  @Get('users')
  users(@Query('q') q?: string) {
    return this.admin.listUsers(q);
  }

  @Post('users/:id/suspend')
  @HttpCode(200)
  suspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setSuspended(id, true);
  }

  @Post('users/:id/unsuspend')
  @HttpCode(200)
  unsuspend(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.setSuspended(id, false);
  }

  @Get('reports')
  reports() {
    return this.admin.openReports();
  }

  @Post('reports/:id/resolve')
  @HttpCode(200)
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.closeReport(id, ReportStatus.RESOLVED);
  }

  @Post('reports/:id/dismiss')
  @HttpCode(200)
  dismiss(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.closeReport(id, ReportStatus.DISMISSED);
  }
}
