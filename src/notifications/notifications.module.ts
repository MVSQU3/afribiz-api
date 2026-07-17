import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Message } from '../messages/entities/message.entity';
import { NotificationsService } from './notifications.service';
import { EmailProvider } from './channels/email/email.provider';

@Module({
  imports: [TypeOrmModule.forFeature([Message])],
  providers: [NotificationsService, EmailProvider],
  exports: [NotificationsService],
})
export class NotificationsModule {}
