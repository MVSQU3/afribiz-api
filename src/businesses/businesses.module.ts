import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Business } from './entities/business.entity';
import { BusinessImage } from './entities/business-image.entity';
import { BusinessesService } from './businesses.service';
import { BusinessesController } from './businesses.controller';
import { ImagesService } from './images.service';
import { ImagesController } from './images.controller';
import { SharePreviewController } from './share-preview.controller';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Business, BusinessImage]),
    AuthModule,
    UsersModule,
  ],
  providers: [BusinessesService, ImagesService],
  controllers: [BusinessesController, ImagesController, SharePreviewController],
  exports: [BusinessesService, TypeOrmModule],
})
export class BusinessesModule {}
