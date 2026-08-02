import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { SavedSearch } from './saved-search.entity';
import { CreateSavedSearchDto } from './dto/create-saved-search.dto';

/** Au-delà, une boîte mail devient un flux : on refuse d'en créer davantage. */
const MAX_SAVED_SEARCHES = 10;

@Injectable()
export class AlertsService {
  constructor(
    @InjectRepository(SavedSearch)
    private readonly repo: Repository<SavedSearch>,
  ) {}

  list(userId: string): Promise<SavedSearch[]> {
    return this.repo.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  async create(
    userId: string,
    dto: CreateSavedSearchDto,
  ): Promise<SavedSearch> {
    const count = await this.repo.countBy({ userId });
    if (count >= MAX_SAVED_SEARCHES) {
      throw new BadRequestException({
        code: 'TOO_MANY_SAVED_SEARCHES',
        message: `You can keep at most ${MAX_SAVED_SEARCHES} alerts`,
      });
    }

    return this.repo.save(
      this.repo.create({
        userId,
        label: dto.label,
        criteria: dto.criteria ?? {},
        // Le point de départ est maintenant : une alerte annonce les
        // nouveautés, elle ne rejoue pas le catalogue existant.
        lastNotifiedAt: new Date(),
        isActive: true,
        unsubscribeToken: randomBytes(24).toString('hex'),
      }),
    );
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const result = await this.repo.delete({ id, userId });
    if (!result.affected) {
      throw new NotFoundException({
        code: 'SAVED_SEARCH_NOT_FOUND',
        message: 'Alert not found',
      });
    }
    return { deleted: true };
  }

  /** Réactivation / mise en pause depuis l'espace de l'acheteur. */
  async setActive(
    userId: string,
    id: string,
    isActive: boolean,
  ): Promise<SavedSearch> {
    const search = await this.repo.findOneBy({ id, userId });
    if (!search) {
      throw new NotFoundException({
        code: 'SAVED_SEARCH_NOT_FOUND',
        message: 'Alert not found',
      });
    }
    search.isActive = isActive;
    // Repartir de maintenant évite de recevoir d'un coup tout ce qui a été
    // publié pendant la pause.
    if (isActive) search.lastNotifiedAt = new Date();
    return this.repo.save(search);
  }

  /**
   * Désinscription depuis un email, sans session.
   *
   * Renvoie `false` si le jeton est inconnu — l'appelant affiche alors le même
   * message que pour un succès : un jeton déjà consommé ne doit pas produire
   * une page d'erreur inquiétante.
   */
  async unsubscribeByToken(token: string): Promise<boolean> {
    const result = await this.repo.update(
      { unsubscribeToken: token },
      { isActive: false },
    );
    return (result.affected ?? 0) > 0;
  }
}
