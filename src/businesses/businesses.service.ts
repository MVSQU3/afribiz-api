import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import {
  Business,
  BusinessSector,
  BusinessStatus,
  BusinessType,
} from './entities/business.entity';
import {
  BusinessSort,
  CreateBusinessDto,
  SearchBusinessesDto,
  UpdateBusinessDto,
} from './dto/create-business.dto';

const EDITABLE_STATUSES = [BusinessStatus.DRAFT, BusinessStatus.PENDING];

/**
 * Expression indexée par la migration BusinessFullTextSearch — elle doit rester
 * **caractère pour caractère** identique à celle du CREATE INDEX, sinon
 * Postgres ignore l'index GIN et repart en scan séquentiel.
 */
const SEARCH_VECTOR = `to_tsvector('french', afriqueexit_unaccent(coalesce(b.title, '') || ' ' || coalesce(b.description, '') || ' ' || coalesce(b.city, '')))`;

/** `websearch_to_tsquery` accepte la syntaxe grand public : guillemets, OR, -mot. */
const SEARCH_QUERY = `websearch_to_tsquery('french', afriqueexit_unaccent(:q))`;

/**
 * Le DTO ne porte-t-il qu'une répétition de l'existant ?
 *
 * Les montants arrivent de Postgres en `numeric`, donc sous forme de chaînes
 * (`"45000000.00"`), alors que le front envoie des nombres : une comparaison
 * stricte les verrait toujours différents et signalerait chaque sauvegarde
 * comme une modification.
 */
function hasRealChange(business: Business, dto: UpdateBusinessDto): boolean {
  return (Object.entries(dto) as [keyof UpdateBusinessDto, unknown][]).some(
    ([key, value]) => {
      if (value === undefined) return false;
      const current = business[key] as unknown;
      if (typeof current === 'number' || typeof value === 'number') {
        return Number(current) !== Number(value);
      }
      return current !== value;
    },
  );
}

/** Critères de filtrage, communs à la recherche publique et aux alertes. */
export interface BusinessCriteria {
  q?: string;
  country?: string;
  city?: string;
  sector?: BusinessSector;
  businessType?: BusinessType;
  minPrice?: number;
  maxPrice?: number;
  minRevenue?: number;
  maxRevenue?: number;
  minProfit?: number;
  maxProfit?: number;
}

/**
 * Applique les critères à une requête déjà amorcée.
 *
 * Partagé entre `search()` et le cron d'alertes : une alerte doit remonter
 * exactement ce que l'acheteur aurait vu en refaisant sa recherche. Dupliquer
 * ces conditions, c'est prendre le risque qu'elles divergent en silence.
 */
export function applyCriteria(
  qb: SelectQueryBuilder<Business>,
  criteria: BusinessCriteria,
): void {
  const q = criteria.q?.trim();

  if (criteria.country)
    qb.andWhere('b.country = :country', { country: criteria.country });
  if (criteria.sector)
    qb.andWhere('b.sector = :sector', { sector: criteria.sector });
  if (criteria.businessType)
    qb.andWhere('b.businessType = :bt', { bt: criteria.businessType });
  // Ville : comparaison normalisée. Le champ est saisi librement par le
  // vendeur — « Abidjan », « abidjan », « Abidjan  » désignent le même endroit.
  // L'expression est celle de l'index IDX_businesses_city_normalized.
  if (criteria.city?.trim())
    qb.andWhere('afriqueexit_unaccent(lower(b.city)) = afriqueexit_unaccent(lower(:city))', {
      city: criteria.city.trim(),
    });

  const range = (
    column: string,
    min: number | undefined | null,
    max: number | undefined | null,
    key: string,
  ) => {
    if (min !== undefined && min !== null)
      qb.andWhere(`${column} >= :min${key}`, { [`min${key}`]: min });
    if (max !== undefined && max !== null)
      qb.andWhere(`${column} <= :max${key}`, { [`max${key}`]: max });
  };

  range('b.askingPrice', criteria.minPrice, criteria.maxPrice, 'Price');
  range('b.annualRevenue', criteria.minRevenue, criteria.maxRevenue, 'Revenue');
  // Le bénéfice peut être négatif : une borne basse à 0 est un filtre utile
  // (« uniquement les affaires rentables »), pas une valeur à ignorer.
  range('b.netProfit', criteria.minProfit, criteria.maxProfit, 'Profit');

  if (q) qb.andWhere(`${SEARCH_VECTOR} @@ ${SEARCH_QUERY}`, { q });
}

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

  /**
   * Édition par le vendeur.
   *
   * Une annonce publiée reste modifiable et **ne quitte pas le catalogue** : la
   * dépublier parce que son vendeur corrige une faute de frappe coûterait plus
   * cher (visites perdues, vendeur découragé) que le risque couvert. La
   * modification est signalée par `needsReview`, la modération la reprend a
   * posteriori et peut la repasser en brouillon si le contenu a dérivé.
   *
   * Un changement sans effet réel — renvoyer les mêmes valeurs — ne déclenche
   * pas de revérification : le wizard sauvegarde à chaque étape, il inonderait
   * sinon la file de modération.
   */
  async update(
    sellerId: string,
    id: string,
    dto: UpdateBusinessDto,
    asAdmin = false,
  ): Promise<Business> {
    const business = await this.findOwned(sellerId, id, asAdmin);

    if (
      !asAdmin &&
      !EDITABLE_STATUSES.includes(business.status) &&
      business.status !== BusinessStatus.PUBLISHED
    ) {
      throw new ForbiddenException({
        code: 'NOT_EDITABLE',
        message: 'Sold or archived listings can no longer be edited',
      });
    }

    const wasPublished = business.status === BusinessStatus.PUBLISHED;
    const changed = wasPublished && hasRealChange(business, dto);

    Object.assign(business, dto);
    if (changed && !asAdmin) {
      business.needsReview = true;
    }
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

  /**
   * Recherche publique paginée.
   *
   * La pagination se fait en deux temps : on sélectionne d'abord les seuls
   * identifiants (sans jointure), puis on charge les entités avec leurs images.
   * Joindre les images avant le LIMIT multiplierait les lignes et fausserait la
   * pagination ; c'est aussi ce qui permet de trier par pertinence sans se
   * heurter au SELECT DISTINCT que TypeORM génère quand skip/take côtoie une
   * relation « to-many ».
   */
  async search(dto: SearchBusinessesDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const q = dto.q?.trim();

    const qb = this.repo
      .createQueryBuilder('b')
      .select('b.id', 'id')
      .where('b.status = :status', { status: BusinessStatus.PUBLISHED });

    applyCriteria(qb, dto);

    // Compté avant d'ajouter le tri : le COUNT n'a que faire de l'ordre.
    const total = await qb.getCount();
    if (total === 0) {
      return { items: [], total, page, limit, pages: 0 };
    }

    // Les annonces mises en avant restent en tête quel que soit le tri demandé.
    qb.orderBy('b.isPremium', 'DESC');

    switch (dto.sort) {
      case BusinessSort.PRICE_ASC:
        qb.addOrderBy('b.askingPrice', 'ASC');
        break;
      case BusinessSort.PRICE_DESC:
        qb.addOrderBy('b.askingPrice', 'DESC');
        break;
      case BusinessSort.YIELD:
        // Multiple prix / bénéfice : le plus bas d'abord. NULLIF neutralise la
        // division par zéro, et NULLS LAST relègue en fin de liste les annonces
        // sans bénéfice exploitable (nul ou négatif) plutôt que de les faire
        // remonter en tête — Postgres classe NULL en premier sur un tri ASC.
        qb.addOrderBy(
          'CASE WHEN b."netProfit" > 0 THEN b."askingPrice" / b."netProfit" END',
          'ASC',
          'NULLS LAST',
        );
        break;
      default:
        // Sans tri explicite, la pertinence arbitre quand une recherche est
        // en cours ; sinon on retombe sur les plus récentes.
        if (q) qb.addOrderBy(`ts_rank(${SEARCH_VECTOR}, ${SEARCH_QUERY})`, 'DESC');
    }

    qb.addOrderBy('b.publishedAt', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit);

    const rows = await qb.getRawMany<{ id: string }>();
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) {
      return { items: [], total, page, limit, pages: Math.ceil(total / limit) };
    }

    // `In` ne garantit aucun ordre : on réapplique celui de la requête.
    const found = await this.repo.find({
      where: { id: In(ids) },
      relations: { images: true },
    });
    const byId = new Map(found.map((b) => [b.id, b]));
    const items = ids.map((id) => byId.get(id)).filter((b): b is Business => !!b);

    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /**
   * Annonces publiées depuis `since` et correspondant aux critères.
   *
   * Alimente le cron d'alertes. Le filtre porte sur `publishedAt` et non
   * `createdAt` : une annonce rédigée il y a trois semaines mais validée ce
   * matin est une nouveauté pour l'acheteur.
   */
  async findNewMatches(
    criteria: BusinessCriteria,
    since: Date,
    limit = 10,
  ): Promise<Business[]> {
    const qb = this.repo
      .createQueryBuilder('b')
      .select('b.id', 'id')
      .where('b.status = :status', { status: BusinessStatus.PUBLISHED })
      .andWhere('b.publishedAt > :since', { since });

    applyCriteria(qb, criteria);

    const rows = await qb
      .orderBy('b.publishedAt', 'DESC')
      .limit(limit)
      .getRawMany<{ id: string }>();

    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];

    const found = await this.repo.find({
      where: { id: In(ids) },
      relations: { images: true },
    });
    const byId = new Map(found.map((b) => [b.id, b]));
    return ids.map((id) => byId.get(id)).filter((b): b is Business => !!b);
  }

  /**
   * Villes ayant au moins une annonce publiée, éventuellement restreintes à un
   * pays. Alimente une liste déroulante plutôt qu'une saisie à l'aveugle : le
   * champ étant libre côté vendeur, l'acheteur ne peut pas deviner l'orthographe
   * exacte utilisée.
   *
   * Le regroupement se fait sur la forme normalisée mais renvoie la graphie la
   * plus courante — sinon « abidjan » et « Abidjan » apparaîtraient deux fois.
   */
  async listCities(country?: string): Promise<string[]> {
    const qb = this.repo
      .createQueryBuilder('b')
      .select('MIN(b.city)', 'city')
      .where('b.status = :status', { status: BusinessStatus.PUBLISHED })
      .groupBy('afriqueexit_unaccent(lower(b.city))')
      .orderBy('MIN(b.city)', 'ASC');

    if (country) qb.andWhere('b.country = :country', { country });

    const rows = await qb.getRawMany<{ city: string }>();
    return rows.map((r) => r.city).filter(Boolean);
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
