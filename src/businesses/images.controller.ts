import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ArrayNotEmpty, IsArray, IsString, IsUrl } from 'class-validator';
import { ImagesService } from './images.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User, UserRole } from '../users/user.entity';

class AttachImageDto {
  @IsUrl({ protocols: ['https'] })
  url: string;
}

class ReorderDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  orderedIds: string[];
}

@Controller('businesses/:businessId/images')
@UseGuards(JwtAuthGuard)
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  @Post('signature')
  signature(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.images.getUploadSignature(user.id, businessId, user.role === UserRole.ADMIN);
  }

  @Post()
  attach(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: AttachImageDto,
  ) {
    return this.images.attach(user.id, businessId, dto.url, user.role === UserRole.ADMIN);
  }

  @Delete(':imageId')
  detach(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.images.detach(user.id, businessId, imageId, user.role === UserRole.ADMIN);
  }

  @Put('order')
  reorder(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: ReorderDto,
  ) {
    return this.images.reorder(user.id, businessId, dto.orderedIds, user.role === UserRole.ADMIN);
  }

  @Put(':imageId/primary')
  setPrimary(
    @CurrentUser() user: User,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.images.setPrimary(user.id, businessId, imageId, user.role === UserRole.ADMIN);
  }
}
