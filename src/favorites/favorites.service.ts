import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Favorite } from './favorite.entity';
import {
  Business,
  BusinessStatus,
} from '../businesses/entities/business.entity';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite)
    private readonly repo: Repository<Favorite>,
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
  ) {}

  /**
   * Ajoute une annonce aux favoris. Idempotent : recliquer ne crée pas de
   * doublon et ne lève pas — `orIgnore()` s'appuie sur la contrainte d'unicité
   * plutôt que sur une lecture préalable, qui laisserait une fenêtre de course.
   */
  async add(userId: string, businessId: string): Promise<{ favorited: true }> {
    const exists = await this.businesses.findOneBy({ id: businessId });
    if (!exists) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business not found',
      });
    }

    await this.repo
      .createQueryBuilder()
      .insert()
      .into(Favorite)
      .values({ userId, businessId })
      .orIgnore()
      .execute();

    return { favorited: true };
  }

  /** Retire des favoris. Idempotent également. */
  async remove(
    userId: string,
    businessId: string,
  ): Promise<{ favorited: false }> {
    await this.repo.delete({ userId, businessId });
    return { favorited: false };
  }

  /**
   * Identifiants seuls — utilisé par le front pour colorer les boutons favori
   * d'une liste sans rapatrier les annonces une seconde fois.
   */
  async listIds(userId: string): Promise<string[]> {
    const rows = await this.repo.find({
      where: { userId },
      select: { businessId: true },
    });
    return rows.map((r) => r.businessId);
  }

  /**
   * Annonces favorites, les plus récemment ajoutées d'abord.
   *
   * Les annonces qui ne sont plus publiées (archivées, vendues) sont conservées
   * en base mais **filtrées** ici : l'acheteur n'a pas à voir réapparaître une
   * affaire qu'il ne peut plus reprendre.
   */
  async list(userId: string): Promise<Business[]> {
    const favorites = await this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    if (favorites.length === 0) return [];

    const ids = favorites.map((f) => f.businessId);
    const found = await this.businesses.find({
      where: { id: In(ids), status: BusinessStatus.PUBLISHED },
      relations: { images: true },
    });

    // `In` ne garantit pas l'ordre : on réapplique celui des favoris.
    const byId = new Map(found.map((b) => [b.id, b]));
    return ids.map((id) => byId.get(id)).filter((b): b is Business => !!b);
  }
}
