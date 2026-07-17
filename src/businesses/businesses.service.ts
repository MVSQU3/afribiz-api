import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Business, BusinessStatus } from './entities/business.entity';
import {
  CreateBusinessDto,
  SearchBusinessesDto,
  UpdateBusinessDto,
} from './dto/create-business.dto';

const EDITABLE_STATUSES = [BusinessStatus.DRAFT, BusinessStatus.PENDING];

@Injectable()
export class BusinessesService {
  constructor(
    @InjectRepository(Business)
    private readonly repo: Repository<Business>,
  ) {}

  // ---------- Côté vendeur ----------

  create(sellerId: string, dto: CreateBusinessDto): Promise<Business> {
    return this.repo.save(this.repo.create({ ...dto, sellerId }));
  }

  async findOwned(sellerId: string, id: string, asAdmin = false): Promise<Business> {
    const business = await this.repo.findOne({
      where: { id },
      relations: { images: true },
    });
    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business not found',
      });
    }
    if (!asAdmin && business.sellerId !== sellerId) {
      throw new ForbiddenException({
        code: 'NOT_OWNER',
        message: 'You do not own this business',
      });
    }
    return business;
  }

  async update(
    sellerId: string,
    id: string,
    dto: UpdateBusinessDto,
    asAdmin = false,
  ): Promise<Business> {
    const business = await this.findOwned(sellerId, id, asAdmin);
    if (!asAdmin && !EDITABLE_STATUSES.includes(business.status)) {
      throw new ForbiddenException({
        code: 'NOT_EDITABLE',
        message: 'Only draft or pending listings can be edited',
      });
    }
    Object.assign(business, dto);
    return this.repo.save(business);
  }

  /** Soumission à modération : draft → pending */
  async submit(sellerId: string, id: string): Promise<Business> {
    const business = await this.findOwned(sellerId, id);
    if (business.status !== BusinessStatus.DRAFT) {
      throw new ForbiddenException({
        code: 'INVALID_STATUS',
        message: 'Only draft listings can be submitted',
      });
    }
    // Un listing soumis doit être complet
    if (Number(business.askingPrice) <= 0 || !business.description?.trim() || !business.reasonForSale?.trim()) {
      throw new ForbiddenException({
        code: 'INCOMPLETE_LISTING',
        message: 'Asking price, description and reason for sale are required before submission',
      });
    }
    business.status = BusinessStatus.PENDING;
    return this.repo.save(business);
  }

  async archive(sellerId: string, id: string): Promise<Business> {
    const business = await this.findOwned(sellerId, id);
    business.status = BusinessStatus.ARCHIVED;
    return this.repo.save(business);
  }

  async findMine(sellerId: string): Promise<(Business & { messagesCount: number })[]> {
    const businesses = await this.repo.find({
      where: { sellerId },
      relations: { images: true },
      order: { createdAt: 'DESC' },
    });
    if (businesses.length === 0) return [];

    // Nombre de messages reçus par listing (une requête groupée)
    const counts: { businessId: string; count: string }[] = await this.repo.query(
      'SELECT "businessId", COUNT(*) as count FROM messages WHERE "businessId" = ANY($1) GROUP BY "businessId"',
      [businesses.map((b) => b.id)],
    );
    const countMap = new Map(counts.map((c) => [c.businessId, parseInt(c.count, 10)]));
    return businesses.map((b) =>
      Object.assign(b, { messagesCount: countMap.get(b.id) ?? 0 }),
    );
  }

  // ---------- Côté public ----------

  async search(dto: SearchBusinessesDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;

    const qb = this.repo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.images', 'img')
      .where('b.status = :status', { status: BusinessStatus.PUBLISHED });

    if (dto.country)
      qb.andWhere('b.country = :country', { country: dto.country });
    if (dto.sector) qb.andWhere('b.sector = :sector', { sector: dto.sector });
    if (dto.businessType)
      qb.andWhere('b.businessType = :bt', { bt: dto.businessType });
    if (dto.minPrice !== undefined)
      qb.andWhere('b.askingPrice >= :minPrice', { minPrice: dto.minPrice });
    if (dto.maxPrice !== undefined)
      qb.andWhere('b.askingPrice <= :maxPrice', { maxPrice: dto.maxPrice });

    qb.orderBy('b.isPremium', 'DESC')
      .addOrderBy('b.publishedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findPublished(id: string): Promise<Business> {
    const business = await this.repo.findOne({
      where: { id, status: BusinessStatus.PUBLISHED },
      relations: { images: true, seller: true },
    });
    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business not found',
      });
    }
    return business;
  }

  /** Incrément de vues simple (dédup plus fine à l'épic 5) */
  async incrementViews(id: string): Promise<void> {
    await this.repo.query(
      `UPDATE businesses SET "viewsCount" = "viewsCount" + 1 WHERE id = $1`,
      [id],
    );
  }
}
