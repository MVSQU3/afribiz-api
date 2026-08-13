import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import {
  Directory,
  DirectoryCategory,
  DirectoryStatus,
} from './entities/directory.entity';
import {
  CreateDirectoryDto,
  SearchDirectoryDto,
  UpdateDirectoryDto,
} from './dto/create-directory.dto';
import { generateUniqueSlug } from './slug.util';

/** Code d'erreur Postgres pour une violation de contrainte d'unicité. */
const UNIQUE_VIOLATION = '23505';

/** Champs exposés au public — ni contact du proposant, ni notes internes. */
const PUBLIC_FIELDS = [
  'd.id',
  'd.slug',
  'd.name',
  'd.website',
  'd.descriptionFr',
  'd.descriptionEn',
  'd.category',
  'd.subcategory',
  'd.country',
  'd.city',
  'd.foundedYear',
  'd.isVerified',
  'd.publishedAt',
];

/** Vrai si l'erreur remontée par TypeORM est un conflit d'unicité. */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string })?.code === UNIQUE_VIOLATION;
}

@Injectable()
export class DirectoryService {
  constructor(
    @InjectRepository(Directory)
    private readonly repository: Repository<Directory>,
  ) {}

  // ---------- Public ----------

  /**
   * Proposition venue du formulaire public.
   *
   * L'entrée naît en `PENDING` : rien ne se publie sans relecture, sinon
   * l'annuaire devient une cible de référencement. Le slug est généré ici — le
   * laisser au proposant lui donnerait le choix de son URL.
   */
  async submit(dto: CreateDirectoryDto): Promise<Directory> {
    // Le site est la seule clé fiable pour reconnaître un doublon : le même
    // logiciel peut être proposé deux fois sous des noms un peu différents.
    const existing = await this.repository.findOne({
      where: { website: dto.website },
    });
    if (existing) {
      throw new ConflictException({
        code: 'DIRECTORY_ALREADY_SUBMITTED',
        message: "Ce site web est déjà répertorié ou en attente d'examen",
      });
    }

    const entry = this.repository.create({
      ...dto,
      slug: await this.buildSlug(dto.name),
      status: DirectoryStatus.PENDING,
    });

    return this.persist(entry);
  }

  /**
   * Liste publique : uniquement les entrées publiées.
   *
   * Le statut est imposé ici et non filtrable depuis le DTO — un filtre exposé
   * laisserait lire les propositions en attente.
   */
  async search(dto: SearchDirectoryDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const q = dto.q?.trim();

    const qb = this.repository
      .createQueryBuilder('d')
      .select(PUBLIC_FIELDS)
      .where('d.status = :status', { status: DirectoryStatus.PUBLISHED });

    if (dto.country)
      qb.andWhere('d.country = :country', { country: dto.country });
    if (dto.category)
      qb.andWhere('d.category = :category', { category: dto.category });

    // Recherche simple, sans index plein texte : l'annuaire est curé à la main
    // et se compte en centaines de lignes, un ILIKE y suffit. Le jour où il
    // change d'échelle, c'est un tsvector qu'il lui faudra, comme les annonces.
    if (q) {
      qb.andWhere(
        '(d.name ILIKE :like OR d.descriptionFr ILIKE :like OR d.descriptionEn ILIKE :like)',{ like: `%${q}%` },
      );
    }

    const total = await qb.getCount();
    if (total === 0) return { items: [], total, page, limit, pages: 0 };

    // `position` d'abord : c'est le levier de mise en avant éditoriale. À
    // position égale, les plus récemment publiées remontent.
    const items = await qb
      .orderBy('d.position', 'DESC')
      .addOrderBy('d.publishedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  /** Fiche publique, adressée par son slug. */
  async findPublished(slug: string): Promise<Directory> {
    const entry = await this.repository
      .createQueryBuilder('d')
      .select(PUBLIC_FIELDS)
      .where('d.slug = :slug', { slug })
      .andWhere('d.status = :status', { status: DirectoryStatus.PUBLISHED })
      .getOne();

    if (!entry) {
      throw new NotFoundException({
        code: 'DIRECTORY_NOT_FOUND',
        message: 'Directory entry not found',
      });
    }
    return entry;
  }

  /** Catégories effectivement représentées — alimente les filtres du front. */
  async listCategories(): Promise<DirectoryCategory[]> {
    const rows = await this.repository
      .createQueryBuilder('d')
      .select('DISTINCT d.category', 'category')
      .where('d.status = :status', { status: DirectoryStatus.PUBLISHED })
      .getRawMany<{ category: DirectoryCategory }>();

    return rows.map((r) => r.category);
  }

  /** Pays représentés, triés — même usage que `listCategories`. */
  async listCountries(): Promise<string[]> {
    const rows = await this.repository
      .createQueryBuilder('d')
      .select('DISTINCT d.country', 'country')
      .where('d.status = :status', { status: DirectoryStatus.PUBLISHED })
      .orderBy('country', 'ASC')
      .getRawMany<{ country: string }>();

    return rows.map((r) => r.country);
  }

  // ---------- Équipe ----------

  /**
   * Saisie directe par l'équipe.
   *
   * Publiée d'emblée : une entrée écrite par l'équipe n'a personne d'autre à
   * attendre, la faire passer par la file de modération lui ferait relire son
   * propre travail.
   */
  async create(dto: CreateDirectoryDto): Promise<Directory> {
    const entry = this.repository.create({
      ...dto,
      slug: await this.buildSlug(dto.name),
      status: DirectoryStatus.PUBLISHED,
      publishedAt: new Date(),
    });

    return this.persist(entry);
  }

  /** Liste complète, tous statuts — réservée à la modération. */
  findAll(status?: DirectoryStatus): Promise<Directory[]> {
    return this.repository.find({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Directory> {
    const entry = await this.repository.findOne({ where: { id } });
    if (!entry) {
      throw new NotFoundException({
        code: 'DIRECTORY_NOT_FOUND',
        message: 'Directory entry not found',
      });
    }
    return entry;
  }

  /**
   * Édition par l'équipe.
   *
   * Le slug ne suit pas le nom automatiquement : une fiche publiée a une URL
   * qui circule, la renommer casserait les liens existants. Il faut le
   * demander explicitement, et il est alors dédoublonné comme à la création.
   */
  async update(id: string, dto: UpdateDirectoryDto): Promise<Directory> {
    const entry = await this.findOne(id);

    // `publishedAt` marque la première mise en ligne et ne bouge plus : c'est
    // la date d'entrée dans l'annuaire, pas celle de la dernière retouche.
    if (
      dto.status === DirectoryStatus.PUBLISHED &&
      entry.publishedAt === null
    ) {
      entry.publishedAt = new Date();
    }

    const { slug, ...rest } = dto;
    Object.assign(entry, rest);

    if (slug && slug !== entry.slug) {
      entry.slug = await this.buildSlug(slug, id);
    }

    return this.persist(entry);
  }

  /** Passage en ligne, avec horodatage de la première publication. */
  publish(id: string): Promise<Directory> {
    return this.update(id, { status: DirectoryStatus.PUBLISHED });
  }

  /** Rejet d'une proposition — le motif est conservé pour la réponse. */
  reject(id: string, moderationNote?: string): Promise<Directory> {
    return this.update(id, {
      status: DirectoryStatus.REJECTED,
      moderationNote,
    });
  }

  /**
   * Suppression définitive.
   *
   * Renvoie l'entrée supprimée : sans elle, l'appelant n'aurait plus aucun
   * moyen d'afficher ce qui vient de disparaître.
   */
  async remove(id: string): Promise<Directory> {
    const entry = await this.findOne(id);
    await this.repository.delete(id);
    return entry;
  }

  // ---------- Interne ----------

  /**
   * Génère un slug libre à partir d'un nom.
   *
   * `excludeId` évite qu'une entrée en cours d'édition se voie elle-même comme
   * un doublon et gagne un `-2` à chaque enregistrement.
   */
  private buildSlug(name: string, excludeId?: string): Promise<string> {
    return generateUniqueSlug(name, (slug) =>
      this.repository.existsBy(
        excludeId ? { slug, id: Not(excludeId) } : { slug },
      ),
    );
  }

  /**
   * Enregistre en traduisant les conflits d'unicité.
   *
   * `buildSlug` interroge la base avant l'insertion, mais une autre requête
   * peut prendre le slug entre-temps. La contrainte `unique` reste l'arbitre :
   * on renvoie un 409 explicite plutôt que de laisser fuir une 500.
   */
  private async persist(entry: Directory): Promise<Directory> {
    try {
      return await this.repository.save(entry);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'DIRECTORY_CONFLICT',
          message: "Ce site web ou cette URL est déjà répertorié(e).",
        });
      }
      throw error;
    }
  }
}
