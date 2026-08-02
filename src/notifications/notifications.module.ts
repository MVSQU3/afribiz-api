import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../messages/entities/message.entity';
import { NotificationsService } from './notifications.service';
import { EmailProvider } from './channels/email/email.provider';

@Module({
  imports: [TypeOrmModule.forFeature([Message])],
  providers: [NotificationsService, EmailProvider],
  // 'EMAIL_PROVIDER' est exporté pour les modules qui envoient leurs propres
  // emails hors du cron (ex. AuthModule pour la réinitialisation).
  exports: [NotificationsService, 'EMAIL_PROVIDER'],
})
export class NotificationsModule {}
