/**
 * Tests e2e des parcours critiques.
 * Nécessite Postgres local (migrations appliquées). Utilise des données
 * aléatoires pour être rejouable sans nettoyage.
 *
 * Lancer : npm run test:e2e
 */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { DataSource } from 'typeorm';

const suffix = Date.now().toString(36) + Math.floor(Math.random() * 1000);
const rand = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');

const seller = {
  email: `seller-${suffix}@test.afriqueexit`,
  phone: `+22507${rand(8)}`,
  password: 'motdepasse123',
  firstName: 'Test',
  lastName: 'Seller',
  country: 'CI',
  language: 'fr',
};
const buyer = {
  email: `buyer-${suffix}@test.afriqueexit`,
  phone: `+22506${rand(8)}`,
  password: 'motdepasse123',
  firstName: 'Test',
  lastName: 'Buyer',
  country: 'SN',
  language: 'en',
};

describe('Parcours critiques Afriqueexit (e2e)', () => {
  let app: INestApplication;
  let sellerToken: string;
  let buyerToken: string;
  let adminToken: string;
  let sellerId: string;
  let businessId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('Auth', () => {
    it('inscrit un vendeur', async () => {
      const res = await http().post('/auth/register').send(seller).expect(201);
      expect(res.body.email).toBe(seller.email);
      expect(res.body.passwordHash).toBeUndefined();
      sellerId = res.body.id;
    });

    it('refuse un email en double', async () => {
      const res = await http()
        .post('/auth/register')
        .send({ ...seller, phone: `+22505${rand(8)}` })
        .expect(409);
      expect(res.body.code).toBe('EMAIL_TAKEN');
    });

    it('refuse un téléphone invalide', async () => {
      const res = await http()
        .post('/auth/register')
        .send({ ...buyer, phone: '0701020304' })
        .expect(400);
      expect(res.body.code).toBe('INVALID_PHONE');
    });

    it('inscrit un acheteur', async () => {
      await http().post('/auth/register').send(buyer).expect(201);
    });

    it('connecte le vendeur (email) et renvoie des tokens', async () => {
      const res = await http()
        .post('/auth/login')
        .send({ identifier: seller.email, password: seller.password })
        .expect(200);
      expect(res.body.accessToken).toBeDefined();
      sellerToken = res.body.accessToken;
    });

    it('connecte l’acheteur (téléphone)', async () => {
      const res = await http()
        .post('/auth/login')
        .send({ identifier: buyer.phone, password: buyer.password })
        .expect(200);
      buyerToken = res.body.accessToken;
    });

    it('rejette un mauvais mot de passe', async () => {
      const res = await http()
        .post('/auth/login')
        .send({ identifier: seller.email, password: 'mauvais' })
        .expect(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('GET /auth/me avec token', async () => {
      const res = await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(200);
      expect(res.body.id).toBe(sellerId);
    });

    it('GET /auth/me sans token → 401', async () => {
      await http().get('/auth/me').expect(401);
    });
  });

  describe('Listing : création → soumission → modération → publication', () => {
    const listing = {
      title: `Boulangerie test ${suffix}`,
      description: 'Boulangerie bien située, clientèle fidèle.',
      country: 'CI',
      city: 'Abidjan',
      sector: 'restauration',
      businessType: 'physical',
      foundedYear: 2020,
      employees: 4,
      annualRevenue: 12000000,
      netProfit: 3000000,
      askingPrice: 18000000,
      reasonForSale: 'Départ à l’étranger',
    };

    it('crée un draft', async () => {
      const res = await http()
        .post('/businesses')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send(listing)
        .expect(201);
      expect(res.body.status).toBe('draft');
      businessId = res.body.id;
    });

    it('le draft n’apparaît pas en recherche publique', async () => {
      const res = await http().get('/businesses').expect(200);
      expect(res.body.items.find((b: { id: string }) => b.id === businessId)).toBeUndefined();
    });

    it('soumet le draft en modération', async () => {
      const res = await http()
        .post(`/businesses/${businessId}/submit`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(200);
      expect(res.body.status).toBe('pending');
    });

    it('un autre utilisateur ne peut pas modifier le listing', async () => {
      await http()
        .patch(`/businesses/${businessId}`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ title: 'Piratage' })
        .expect(403);
    });

    it('l’admin approuve → published', async () => {
      // Promouvoir un compte admin à la volée via la DB
      const ds = app.get(DataSource);
      const adminEmail = `admin-${suffix}@test.afriqueexit`;
      await http()
        .post('/auth/register')
        .send({ ...buyer, email: adminEmail, phone: `+22501${rand(8)}` })
        .expect(201);
      await ds.query(`UPDATE users SET role = 'admin' WHERE email = $1`, [adminEmail]);
      const login = await http()
        .post('/auth/login')
        .send({ identifier: adminEmail, password: buyer.password })
        .expect(200);
      adminToken = login.body.accessToken;

      const res = await http()
        .post(`/admin/businesses/${businessId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(res.body.status).toBe('published');
      expect(res.body.publishedAt).toBeTruthy();
    });

    it('un non-admin ne peut pas approuver', async () => {
      await http()
        .post(`/admin/businesses/${businessId}/approve`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(403);
    });

    it('le listing publié est visible publiquement', async () => {
      const res = await http().get(`/businesses/${businessId}`).expect(200);
      expect(res.body.title).toContain('Boulangerie');
      expect(res.body.seller.firstName).toBeDefined();
      expect(res.body.seller.email).toBeUndefined(); // données vendeur anonymisées
    });
  });

  describe('Messagerie', () => {
    it('l’acheteur contacte le vendeur', async () => {
      await http()
        .post('/messages')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ businessId, receiverId: sellerId, content: 'Bonjour, ce business est-il toujours disponible ?' })
        .expect(201);
    });

    it('refuse un destinataire arbitraire (ni vendeur ni participant)', async () => {
      // adminToken appartient à un 3e compte sans conversation
      const me = await http().get('/auth/me').set('Authorization', `Bearer ${adminToken}`);
      await http()
        .post('/messages')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ businessId, receiverId: me.body.id, content: 'spam' })
        .expect(403);
    });

    it('le vendeur voit la conversation avec compteur non-lu', async () => {
      const res = await http()
        .get('/messages/conversations')
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(200);
      const conv = res.body.find((c: { businessId: string }) => c.businessId === businessId);
      expect(conv).toBeDefined();
      expect(conv.unreadCount).toBe(1);
      expect(conv.business.title).toContain('Boulangerie');
    });

    it('ouvrir le fil marque comme lu, et le vendeur répond', async () => {
      const buyerRes = await http().get('/auth/me').set('Authorization', `Bearer ${buyerToken}`);
      await http()
        .get(`/messages/conversations/${businessId}/${buyerRes.body.id}`)
        .set('Authorization', `Bearer ${sellerToken}`)
        .expect(200);
      await http()
        .post('/messages')
        .set('Authorization', `Bearer ${sellerToken}`)
        .send({ businessId, receiverId: buyerRes.body.id, content: 'Oui, toujours disponible !' })
        .expect(201);
      const convs = await http()
        .get('/messages/conversations')
        .set('Authorization', `Bearer ${sellerToken}`);
      const conv = convs.body.find((c: { businessId: string }) => c.businessId === businessId);
      expect(conv.unreadCount).toBe(0);
    });
  });
});
