import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BusinessesModule } from './businesses/businesses.module';
import { AdminModule } from './admin/admin.module';
import { MessagesModule } from './messages/messages.module';
import { NotificationsModule } from './notifications/notifications.module';
import { FavoritesModule } from './favorites/favorites.module';
import { AlertsModule } from './alerts/alerts.module';
import { DirectoryModule } from './directory/directory.module';
import { ScheduleModule } from '@nestjs/schedule';
import configuration from './config/configuration';
import { envValidationSchema } from './config/env.validation';
import { THROTTLE_DEFAULT } from './config/throttle';
import { dataSourceOptions } from './data-source';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: false },
    }),
    // Limitation de débit. Désactivée en test : les e2e enchaînent les
    // inscriptions et connexions, comme le cron de notifications on neutralise
    // le mécanisme plutôt que de gonfler les quotas.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ...THROTTLE_DEFAULT }],
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    TypeOrmModule.forRoot(dataSourceOptions),
    UsersModule,
    AuthModule,
    BusinessesModule,
    AdminModule,
    MessagesModule,
    NotificationsModule,
    FavoritesModule,
    AlertsModule,
    DirectoryModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Garde globale : toute route est plafonnée par défaut, les routes
    // sensibles resserrent le quota avec @Throttle().
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
