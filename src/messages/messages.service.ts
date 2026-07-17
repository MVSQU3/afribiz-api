import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from './entities/message.entity';
import { CreateMessageDto } from './dto/create-message.dto';
import { Business, BusinessStatus } from '../businesses/entities/business.entity';
import { User } from '../users/user.entity';

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messagesRepo: Repository<Message>,
    @InjectRepository(Business)
    private readonly businessesRepo: Repository<Business>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
  ) {}

  async sendMessage(senderId: string, dto: CreateMessageDto): Promise<Message> {
    if (senderId === dto.receiverId) {
      throw new BadRequestException({
        code: 'INVALID_RECEIVER',
        message: 'You cannot send a message to yourself',
      });
    }

    const business = await this.businessesRepo.findOneBy({ id: dto.businessId });
    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business not found',
      });
    }

    if (business.status !== BusinessStatus.PUBLISHED) {
      throw new ForbiddenException({
        code: 'NOT_PUBLISHED',
        message: 'You can only send messages for published businesses',
      });
    }

    // Sécurité : le destinataire doit être le vendeur du business,
    // ou un interlocuteur avec qui une conversation existe déjà sur ce business
    // (cas du vendeur qui répond à un acheteur).
    if (dto.receiverId !== business.sellerId) {
      const existing = await this.messagesRepo.findOne({
        where: [
          { businessId: dto.businessId, senderId: dto.receiverId, receiverId: senderId },
          { businessId: dto.businessId, senderId, receiverId: dto.receiverId },
        ],
      });
      if (!existing) {
        throw new ForbiddenException({
          code: 'INVALID_RECEIVER',
          message: 'Receiver must be the seller or an existing conversation participant',
        });
      }
    }

    const message = this.messagesRepo.create({
      senderId,
      receiverId: dto.receiverId,
      businessId: dto.businessId,
      content: dto.content,
    });

    return this.messagesRepo.save(message);
  }

  async getConversations(userId: string) {
    // Regroupe les messages par annonce et interlocuteur
    const rawConversations = await this.messagesRepo
      .createQueryBuilder('m')
      .select('m.businessId', 'businessId')
      .addSelect(
        `CASE WHEN m."senderId" = :userId THEN m."receiverId" ELSE m."senderId" END`,
        'interlocutorId',
      )
      .addSelect('MAX(m.createdAt)', 'lastMessageAt')
      .addSelect(
        `SUM(CASE WHEN m."receiverId" = :userId AND m."isRead" = false THEN 1 ELSE 0 END)`,
        'unreadCount',
      )
      .where('m.senderId = :userId OR m.receiverId = :userId', { userId })
      .groupBy('m.businessId')
      .addGroupBy(
        `CASE WHEN m."senderId" = :userId THEN m."receiverId" ELSE m."senderId" END`,
      )
      .orderBy('"lastMessageAt"', 'DESC')
      .getRawMany();

    // Enrichissement : business, interlocuteur et aperçu du dernier message
    if (rawConversations.length === 0) return [];

    const businessIds = [...new Set(rawConversations.map((c) => c.businessId))];
    const interlocutorIds = [...new Set(rawConversations.map((c) => c.interlocutorId))];

    const [businesses, interlocutors] = await Promise.all([
      this.businessesRepo.find({
        where: businessIds.map((id) => ({ id })),
        relations: { images: true },
      }),
      this.usersRepo.find({ where: interlocutorIds.map((id) => ({ id })) }),
    ]);
    const businessMap = new Map(businesses.map((b) => [b.id, b]));
    const userMap = new Map(interlocutors.map((u) => [u.id, u]));

    return Promise.all(
      rawConversations.map(async (c) => {
        const business = businessMap.get(c.businessId);
        const interlocutor = userMap.get(c.interlocutorId);
        const lastMessage = await this.messagesRepo.findOne({
          where: [
            { businessId: c.businessId, senderId: userId, receiverId: c.interlocutorId },
            { businessId: c.businessId, senderId: c.interlocutorId, receiverId: userId },
          ],
          order: { createdAt: 'DESC' },
        });
        const primary = business?.images?.find((i) => i.isPrimary) ?? business?.images?.[0];
        return {
          businessId: c.businessId,
          interlocutorId: c.interlocutorId,
          lastMessageAt: c.lastMessageAt,
          unreadCount: parseInt(c.unreadCount || '0', 10),
          business: business
            ? { id: business.id, title: business.title, imageUrl: primary?.url ?? null }
            : null,
          interlocutor: interlocutor
            ? { id: interlocutor.id, firstName: interlocutor.firstName, lastName: interlocutor.lastName }
            : null,
          lastMessagePreview: lastMessage ? lastMessage.content.slice(0, 80) : null,
        };
      }),
    );
  }

  async getConversationHistory(userId: string, businessId: string, interlocutorId: string) {
    // 1. Récupérer l'historique
    const messages = await this.messagesRepo
      .createQueryBuilder('m')
      .where('m.businessId = :businessId', { businessId })
      .andWhere(
        `((m.senderId = :userId AND m.receiverId = :interlocutorId) OR (m.senderId = :interlocutorId AND m.receiverId = :userId))`,
        { userId, interlocutorId },
      )
      .orderBy('m.createdAt', 'ASC')
      .getMany();

    // 2. Marquer comme lus les messages reçus non lus
    const unreadMessagesIds = messages
      .filter((m) => m.receiverId === userId && !m.isRead)
      .map((m) => m.id);

    if (unreadMessagesIds.length > 0) {
      await this.messagesRepo.update(unreadMessagesIds, { isRead: true });
      // Mettre à jour l'état en mémoire pour le retour
      messages.forEach((m) => {
        if (unreadMessagesIds.includes(m.id)) {
          m.isRead = true;
        }
      });
    }

    return messages;
  }
}
