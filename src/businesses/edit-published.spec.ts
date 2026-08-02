import { ForbiddenException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { BusinessesService } from './businesses.service';
import { Business, BusinessStatus } from './entities/business.entity';
import { AdminService } from '../admin/admin.service';
import { User } from '../users/user.entity';
import { Report } from '../reports/report.entity';

/**
 * Règle métier : une annonce publiée reste modifiable et ne quitte pas le
 * catalogue ; la modification est signalée pour revérification a posteriori.
 * C'est un compromis entre l'expérience vendeur et la promesse « annonces
 * vérifiées » — ces tests le figent.
 */

const published = (): Business =>
  ({
    id: 'biz-1',
    sellerId: 'seller-1',
    title: 'Supermarché de quartier',
    description: 'Commerce de proximité.',
    city: 'Abidjan',
    country: 'CI',
    // Postgres renvoie les `numeric` sous forme de chaînes.
    askingPrice: '45000000.00',
    annualRevenue: '82000000.00',
    netProfit: '14000000.00',
    employees: 12,
    status: BusinessStatus.PUBLISHED,
    needsReview: false,
    publishedAt: new Date('2026-01-15'),
  }) as unknown as Business;

function makeService(business: Business) {
  const repo = {
    findOne: jest.fn().mockResolvedValue(business),
    save: jest.fn((b: Business) => Promise.resolve(b)),
  } as unknown as Repository<Business>;
  return new BusinessesService(repo);
}

describe("Édition d'une annonce publiée", () => {
  it('reste publiée et repasse en revérification', async () => {
    const business = published();
    const service = makeService(business);

    const updated = await service.update('seller-1', 'biz-1', {
      title: 'Supermarché de quartier — Cocody',
    });

    expect(updated.status).toBe(BusinessStatus.PUBLISHED);
    expect(updated.needsReview).toBe(true);
    expect(updated.title).toBe('Supermarché de quartier — Cocody');
  });

  /**
   * Le wizard sauvegarde à chaque étape et renvoie tous les champs, souvent
   * inchangés. Sans cette garde, chaque passage inonderait la modération.
   */
  it('ignore une sauvegarde qui ne change rien', async () => {
    const business = published();
    const service = makeService(business);

    const updated = await service.update('seller-1', 'biz-1', {
      title: 'Supermarché de quartier',
      description: 'Commerce de proximité.',
      city: 'Abidjan',
    });

    expect(updated.needsReview).toBe(false);
  });

  /** Le front envoie des nombres, la base rend des chaînes : 45000000 == "45000000.00". */
  it('ne confond pas un montant réécrit à l’identique avec une modification', async () => {
    const business = published();
    const service = makeService(business);

    const updated = await service.update('seller-1', 'biz-1', {
      askingPrice: 45000000,
      annualRevenue: 82000000,
      netProfit: 14000000,
    });

    expect(updated.needsReview).toBe(false);
  });

  it('détecte un vrai changement de prix', async () => {
    const business = published();
    const service = makeService(business);

    const updated = await service.update('seller-1', 'biz-1', {
      askingPrice: 30000000,
    });

    expect(updated.needsReview).toBe(true);
  });

  it('ne marque pas les brouillons', async () => {
    const draft = { ...published(), status: BusinessStatus.DRAFT } as Business;
    const service = makeService(draft);

    const updated = await service.update('seller-1', 'biz-1', {
      title: 'Autre',
    });

    expect(updated.needsReview).toBe(false);
    expect(updated.status).toBe(BusinessStatus.DRAFT);
  });

  it('refuse la modification d’une annonce archivée', async () => {
    const archived = {
      ...published(),
      status: BusinessStatus.ARCHIVED,
    } as Business;
    const service = makeService(archived);

    await expect(
      service.update('seller-1', 'biz-1', { title: 'Autre' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('laisse un admin corriger sans déclencher de revérification', async () => {
    const business = published();
    const service = makeService(business);

    const updated = await service.update(
      'admin-1',
      'biz-1',
      { title: 'Corrigé' },
      true,
    );

    expect(updated.needsReview).toBe(false);
  });
});

describe('Modération d’une annonce modifiée', () => {
  function makeAdmin(business: Business) {
    const businesses = {
      findOneBy: jest.fn().mockResolvedValue(business),
      save: jest.fn((b: Business) => Promise.resolve(b)),
      find: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    } as unknown as Repository<Business>;
    return new AdminService(
      businesses,
      {} as unknown as Repository<User>,
      {} as unknown as Repository<Report>,
    );
  }

  it('approuve sans réécrire la date de publication', async () => {
    const business = { ...published(), needsReview: true } as Business;
    const originalDate = business.publishedAt;
    const admin = makeAdmin(business);

    const result = await admin.approve('biz-1');

    expect(result.needsReview).toBe(false);
    expect(result.status).toBe(BusinessStatus.PUBLISHED);
    // Sinon une simple correction remonterait en tête des annonces récentes.
    expect(result.publishedAt).toBe(originalDate);
  });

  it('dépublie quand le contenu modifié est rejeté', async () => {
    const business = { ...published(), needsReview: true } as Business;
    const admin = makeAdmin(business);

    const result = await admin.reject('biz-1', 'Chiffres incohérents');

    expect(result.status).toBe(BusinessStatus.DRAFT);
    expect(result.needsReview).toBe(false);
    expect(result.moderationNote).toBe('Chiffres incohérents');
  });

  it('refuse de modérer une annonce publiée qui n’a pas été modifiée', async () => {
    const admin = makeAdmin(published());
    await expect(admin.approve('biz-1')).rejects.toThrow();
  });
});
