import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '../messages/entities/message.entity';
import { NotificationChannel } from './channels/notification-channel.interface';
import { fr } from './templates/fr';
import { en } from './templates/en';
import { UserLanguage } from '../users/user.entity';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Message)
    private readonly messagesRepo: Repository<Message>,
    @Inject('EMAIL_PROVIDER')
    private readonly emailProvider: NotificationChannel,
  ) { }

  @Cron(CronExpression.EVERY_5_MINUTES, { disabled: process.env.NODE_ENV === 'test' })
  async handleUnreadMessagesNotifications() {
    this.logger.log('Running unread messages notification cron...');

    // 1. Récupérer les groupes de messages non lus et non notifiés
    const groups = await this.messagesRepo
      .createQueryBuilder('m')
      .innerJoin('m.receiver', 'receiver')
      .innerJoin('m.business', 'business')
      .select('m.receiverId', 'receiverId')
      .addSelect('m.businessId', 'businessId')
      .addSelect('receiver.language', 'language')
      .addSelect('receiver.email', 'email')
      .addSelect('business.title', 'businessTitle')
      .addSelect('COUNT(m.id)', 'count')
      // array_agg(m.id) retourne un tableau des UUIDs concernés par ce groupe
      .addSelect('array_agg(m.id)', 'messageIds')
      .where('m.isRead = false')
      .andWhere('m.isNotified = false')
      .andWhere('receiver.isSuspended = false')
      .groupBy('m.receiverId')
      .addGroupBy('m.businessId')
      .addGroupBy('receiver.language')
      .addGroupBy('receiver.email')
      .addGroupBy('business.title')
      .getRawMany();

    if (!groups.length) {
      return;
    }

    // 2. Traiter chaque groupe
    for (const group of groups) {
      const messageIds: string[] = group.messageIds;
      const count: number = parseInt(group.count, 10);

      // Anti-course (Race condition) : Mettre à jour isNotified AVANT d'envoyer
      // On s'assure qu'on ne met à jour QUE si isNotified est toujours false.
      const updateResult = await this.messagesRepo
        .createQueryBuilder()
        .update(Message)
        .set({ isNotified: true })
        .where('id IN (:...ids)', { ids: messageIds })
        .andWhere('isNotified = false')
        .execute();

      // Si le nombre de lignes mises à jour est 0, un autre tick a déjà traité ces messages.
      if (updateResult.affected === 0) {
        this.logger.warn(`Messages already notified for receiver ${group.receiverId}, skipping.`);
        continue;
      }

      // 3. Préparer et envoyer l'email
      const template = group.language === UserLanguage.EN ? en : fr;
      const subject = template.unreadMessagesSubject(group.businessTitle);
      const content = template.unreadMessagesBody(count, group.businessTitle);

      try {
        await this.emailProvider.send(group.email, subject, content);
        this.logger.log(`Notification sent to ${group.email} for business ${group.businessId}`);
      } catch (error) {
        this.logger.error(`Failed to send notification to ${group.email}`, error);
        // Si ça échoue, on pourrait remettre isNotified à false, ou gérer des retries via un provider plus robuste.
        // Pour l'instant on log l'erreur.
      }
    }
  }
}
