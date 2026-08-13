import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Business, BusinessStatus } from '../businesses/entities/business.entity';
import { User } from '../users/user.entity';
import { Report, ReportStatus } from '../reports/report.entity';
import { UserRole, UserLanguage } from '../users/user.entity';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Business) private readonly businesses: Repository<Business>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Report) private readonly reports: Repository<Report>,
  ) {}

  // ---------- Modération des listings ----------

  /**
   * File de modération : les annonces soumises **et** celles modifiées après
   * publication. Ces dernières restent visibles du public en attendant — la
   * revérification est a posteriori (voir `BusinessesService.update`).
   */
  pendingBusinesses() {
    return this.businesses.find({
      where: [
        { status: BusinessStatus.PENDING },
        { status: BusinessStatus.PUBLISHED, needsReview: true },
      ],
      relations: { images: true, seller: true },
      order: { createdAt: 'ASC' },
    });
  }

  /** Une annonce est-elle en attente d'un premier examen ou d'une revérification ? */
  private assertReviewable(business: Business) {
    const reviewable =
      business.status === BusinessStatus.PENDING ||
      (business.status === BusinessStatus.PUBLISHED && business.needsReview);
    if (!reviewable) {
      throw new BadRequestException({
        code: 'INVALID_STATUS',
        message: 'Listing is not awaiting review',
      });
    }
  }

  async approve(id: string) {
    const business = await this.businesses.findOneBy({ id });
    if (!business) throw new NotFoundException({ code: 'BUSINESS_NOT_FOUND', message: 'Not found' });
    this.assertReviewable(business);

    // `publishedAt` n'est posé qu'à la première publication : le réécrire
    // ferait remonter une simple correction en tête des annonces récentes.
    if (business.status !== BusinessStatus.PUBLISHED) {
      business.status = BusinessStatus.PUBLISHED;
      business.publishedAt = new Date();
    }
    business.needsReview = false;
    business.moderationNote = null;
    return this.businesses.save(business);
  }

  async reject(id: string, reason: string) {
    const business = await this.businesses.findOneBy({ id });
    if (!business) throw new NotFoundException({ code: 'BUSINESS_NOT_FOUND', message: 'Not found' });
    this.assertReviewable(business);

    // Rejeter une modification retire l'annonce du catalogue : c'est le seul
    // moyen d'arrêter un contenu qui a dérivé après validation.
    business.status = BusinessStatus.DRAFT;
    business.needsReview = false;
    business.moderationNote = reason;
    return this.businesses.save(business);
  }

  // ---------- Utilisateurs ----------

  listUsers(query?: string) {
    const where = query
      ? [
          { email: ILike(`%${query}%`) },
          { firstName: ILike(`%${query}%`) },
          { lastName: ILike(`%${query}%`) },
          { phone: ILike(`%${query}%`) },
        ]
      : undefined;
    return this.users.find({ where, order: { createdAt: 'DESC' }, take: 100 });
  }

  async setSuspended(id: string, suspended: boolean) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Not found' });
    user.isSuspended = suspended;
    await this.users.save(user);
    if (suspended) {
      // Dépublier tous ses listings publiés
      await this.businesses.update(
        { sellerId: id, status: BusinessStatus.PUBLISHED },
        { status: BusinessStatus.ARCHIVED },
      );
    }
    const { passwordHash: _, ...safe } = user;
    return safe;
  }

  // ---------- Signalements ----------

  openReports() {
    return this.reports.find({
      where: { status: ReportStatus.OPEN },
      relations: { business: true, reporter: true },
      order: { createdAt: 'ASC' },
    });
  }

  async closeReport(id: string, status: ReportStatus.RESOLVED | ReportStatus.DISMISSED) {
    const report = await this.reports.findOneBy({ id });
    if (!report) throw new NotFoundException({ code: 'REPORT_NOT_FOUND', message: 'Not found' });
    report.status = status;
    return this.reports.save(report);
  }

  // ---------- Seed (phase 1 lancement) ----------

  /**
   * Crée une annonce publiée au nom d'un vendeur.
   * Si le vendeur (par téléphone) n'existe pas, un compte seller est créé
   * avec un mot de passe aléatoire (il pourra le réinitialiser plus tard).
   */
  async seedListing(dto: {
    seller: { firstName: string; lastName: string; phone: string; email?: string; country: string };
    business: Partial<Business>;
  }) {
    const phone = parsePhoneNumberFromString(dto.seller.phone);
    if (!phone || !phone.isValid()) {
      throw new BadRequestException({ code: 'INVALID_PHONE', message: 'Invalid seller phone' });
    }
    const e164 = phone.number;

    let seller = await this.users.findOneBy({ phone: e164 });
    if (!seller) {
      seller = await this.users.save(
        this.users.create({
          email: dto.seller.email?.toLowerCase() ?? `seed-${e164.replace('+', '')}@afriqueexit.local`,
          phone: e164,
          passwordHash: await bcrypt.hash(randomBytes(16).toString('hex'), 12),
          role: UserRole.SELLER,
          firstName: dto.seller.firstName,
          lastName: dto.seller.lastName,
          country: dto.seller.country,
          language: UserLanguage.FR,
        }),
      );
    }

    const business = await this.businesses.save(
      this.businesses.create({
        ...dto.business,
        sellerId: seller.id,
        status: BusinessStatus.PUBLISHED,
        publishedAt: new Date(),
      }),
    );
    return { sellerId: seller.id, businessId: business.id };
  }
}
