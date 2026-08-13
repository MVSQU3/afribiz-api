import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  DirectoryCategory,
  DirectoryStatus,
} from '../entities/directory.entity';

/** Normalise une saisie libre : espaces en trop retirés. */
const trim = ({ value }: { value: string }) => value?.trim();

/** Code ISO 3166-1 alpha-2, normalisé en majuscules. */
const upper = ({ value }: { value: string }) => value?.trim().toUpperCase();

const ISO_COUNTRY = /^[A-Z]{2}$/;
const ISO_COUNTRY_MESSAGE = 'country must be a 2-letter ISO 3166-1 code';

/**
 * Proposition d'un logiciel pour l'annuaire.
 *
 * Le formulaire est public : ni `status`, ni `position`, ni `slug`, ni
 * `isVerified` n'y figurent. Le statut est fixé à `PENDING` par l'entité, le
 * reste relève de la relecture — les exposer ici laisserait n'importe qui se
 * publier vérifié en tête de liste.
 */
export class CreateDirectoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @Transform(trim)
  name: string;

  /**
   * `require_protocol` impose un schéma explicite : sans lui, « exemple.com »
   * serait accepté puis rendu en lien relatif dans la page. `require_tld`
   * écarte les adresses internes.
   */
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_tld: true,
  })
  @MaxLength(255)
  @Transform(trim)
  website: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  @Transform(trim)
  descriptionFr: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  @Transform(trim)
  descriptionEn: string;

  @IsEnum(DirectoryCategory)
  category: DirectoryCategory;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(trim)
  subcategory?: string;

  /**
   * Pas de `@IsIn(SUPPORTED_COUNTRIES)` : l'annuaire couvre tout le continent,
   * contrairement aux annonces limitées aux six pays ouverts.
   */
  @Matches(ISO_COUNTRY, { message: ISO_COUNTRY_MESSAGE })
  @Transform(upper)
  country: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(trim)
  city?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1970)
  @Max(new Date().getFullYear())
  foundedYear?: number;

  /** Contact du proposant, pour revenir vers lui — jamais affiché. */
  @IsOptional()
  @IsEmail()
  @MaxLength(180)
  @Transform(({ value }: { value: string }) => value?.trim().toLowerCase())
  submitterEmail?: string;
}

/**
 * Édition par l'équipe : tous les champs de la proposition, plus ceux que le
 * public ne peut pas toucher.
 */
export class UpdateDirectoryDto extends PartialType(CreateDirectoryDto) {
  /** Minuscules, chiffres et tirets — le slug se retrouve dans l'URL. */
  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug must be lowercase alphanumeric words separated by hyphens',
  })
  @MaxLength(80)
  slug?: string;

  @IsOptional()
  @IsEnum(DirectoryStatus)
  status?: DirectoryStatus;

  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trim)
  moderationNote?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  position?: number;
}

/**
 * Filtres de la page publique.
 *
 * Pas de `status` : la liste publique ne montre que les entrées publiées, et
 * c'est au service de l'imposer — un filtre exposé permettrait de lire les
 * propositions en attente.
 */
export class SearchDirectoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trim)
  q?: string;

  @IsOptional()
  @Matches(ISO_COUNTRY, { message: ISO_COUNTRY_MESSAGE })
  @Transform(upper)
  country?: string;

  @IsOptional()
  @IsEnum(DirectoryCategory)
  category?: DirectoryCategory;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
