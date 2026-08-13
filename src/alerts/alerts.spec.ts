import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AlertsService } from './alerts.service';
import { SavedSearch } from './saved-search.entity';
import { fr } from '../notifications/templates/fr';
import { en } from '../notifications/templates/en';
import { AlertEmailData } from '../notifications/templates/alert-listing';

const data: AlertEmailData = {
  label: 'Commerce en Côte d’Ivoire',
  listings: [
    {
      title: 'Supermarché de quartier',
      city: 'Abidjan',
      country: 'CI',
      price: '45 000 000 F CFA',
      url: 'https://afriqueexit.africa/businesses/abc',
    },
    {
      title: 'Boulangerie artisanale',
      city: 'Bouaké',
      country: 'CI',
      price: '12 000 000 F CFA',
      url: 'https://afriqueexit.africa/businesses/def',
    },
  ],
  searchUrl: 'https://afriqueexit.africa/search',
  unsubscribeUrl: 'https://afriqueexit.africa/alerts/unsubscribe?token=xyz',
};

describe("Email d'alerte", () => {
  for (const [lang, tpl] of [
    ['fr', fr],
    ['en', en],
  ] as const) {
    describe(lang, () => {
      it('accorde le sujet au nombre d’annonces', () => {
        expect(tpl.newListingsSubject(1, 'Test')).not.toContain('1 ');
        expect(tpl.newListingsSubject(3, 'Test')).toContain('3');
        expect(tpl.newListingsSubject(3, 'Test')).toContain('Test');
      });

      it('liste chaque annonce avec son lien', () => {
        const body = tpl.newListingsBody(data);
        for (const listing of data.listings) {
          expect(body).toContain(listing.title);
          expect(body).toContain(listing.price);
          expect(body).toContain(listing.url);
        }
      });

      /**
       * Un email d'alerte sans lien de désinscription est un problème légal
       * autant que de délivrabilité — les fournisseurs le classent en spam.
       */
      it('porte toujours un lien de désinscription', () => {
        expect(tpl.newListingsBody(data)).toContain(data.unsubscribeUrl);
      });

      it('reste lisible avec une seule annonce', () => {
        const body = tpl.newListingsBody({
          ...data,
          listings: [data.listings[0]],
        });
        expect(body).toContain(data.listings[0].url);
        expect(body).toContain(data.unsubscribeUrl);
      });
    });
  }
});

describe('AlertsService', () => {
  /** Dépôt minimal : seules les méthodes réellement appelées sont simulées. */
  function makeRepo(overrides: Partial<Repository<SavedSearch>> = {}) {
    return {
      countBy: jest.fn().mockResolvedValue(0),
      create: jest.fn((v: Partial<SavedSearch>) => v as SavedSearch),
      save: jest.fn((v: SavedSearch) => Promise.resolve(v)),
      find: jest.fn().mockResolvedValue([]),
      findOneBy: jest.fn().mockResolvedValue(null),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      ...overrides,
    } as unknown as Repository<SavedSearch>;
  }

  it('génère un jeton de désinscription imprévisible', async () => {
    const repo = makeRepo();
    const service = new AlertsService(repo);

    const a = await service.create('user-1', { label: 'A' });
    const b = await service.create('user-1', { label: 'B' });

    expect(a.unsubscribeToken).toHaveLength(48); // 24 octets en hexadécimal
    expect(a.unsubscribeToken).not.toBe(b.unsubscribeToken);
  });

  /**
   * Une alerte créée aujourd'hui ne doit pas déverser tout le catalogue
   * existant dans la boîte de l'acheteur : le point de départ est maintenant.
   */
  it('ne notifie jamais l’existant', async () => {
    const service = new AlertsService(makeRepo());
    const before = Date.now();

    const created = await service.create('user-1', { label: 'Commerce' });

    expect(created.lastNotifiedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(created.isActive).toBe(true);
  });

  it('accepte une alerte sans critère (toutes les nouveautés)', async () => {
    const service = new AlertsService(makeRepo());
    const created = await service.create('user-1', { label: 'Tout' });
    expect(created.criteria).toEqual({});
  });

  it('plafonne le nombre d’alertes par compte', async () => {
    const repo = makeRepo({
      countBy: jest.fn().mockResolvedValue(10),
    });
    const service = new AlertsService(repo);

    await expect(
      service.create('user-1', { label: 'Onzième' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('reprend la surveillance à la date de reprise, pas à celle de la pause', async () => {
    const paused = {
      id: 's1',
      userId: 'user-1',
      isActive: false,
      lastNotifiedAt: new Date('2020-01-01'),
    } as SavedSearch;
    const repo = makeRepo({
      findOneBy: jest.fn().mockResolvedValue(paused),
    });
    const service = new AlertsService(repo);

    const resumed = await service.setActive('user-1', 's1', true);

    expect(resumed.isActive).toBe(true);
    expect(resumed.lastNotifiedAt.getFullYear()).toBe(new Date().getFullYear());
  });

  it('reste silencieux sur un jeton de désinscription inconnu', async () => {
    const repo = makeRepo({
      update: jest.fn().mockResolvedValue({ affected: 0 }),
    });
    const service = new AlertsService(repo);

    await expect(service.unsubscribeByToken('inconnu')).resolves.toBe(false);
  });
});
