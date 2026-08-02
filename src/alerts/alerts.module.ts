import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SavedSearch } from './saved-search.entity';
import { AlertsService } from './alerts.service';
import { AlertsController } from './alerts.controller';
import { AlertsCron } from './alerts.cron';
import { BusinessesModule } from '../businesses/businesses.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SavedSearch]),
    // BusinessesModule pour réutiliser les filtres de recherche,
    // NotificationsModule pour 'EMAIL_PROVIDER'.
    BusinessesModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
  ],
  providers: [AlertsService, AlertsCron],
  controllers: [AlertsController],
})
export class AlertsModule {}
