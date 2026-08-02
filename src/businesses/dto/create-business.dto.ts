import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import { BusinessSector, BusinessType } from '../entities/business.entity';
import { SUPPORTED_COUNTRIES } from '../../auth/dto/register.dto';

export class CreateBusinessDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @IsString()
  description: string;

  @IsIn(SUPPORTED_COUNTRIES)
  country: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsEnum(BusinessSector)
  sector: BusinessSector;

  @IsEnum(BusinessType)
  businessType: BusinessType;

  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear())
  foundedYear: number;

  @IsInt()
  @Min(0)
  employees: number;

  @IsNumber()
  @Min(0)
  annualRevenue: number;

  @IsNumber()
  @Min(0)
  netProfit: number;

  @IsNumber()
  @Min(0) // 0 autorisé en draft — prix exigé à la soumission
  askingPrice: number;

  @IsString()
  reasonForSale: string;
}

/** Édition : tous les champs optionnels (le wizard sauvegarde étape par étape) */
export class UpdateBusinessDto extends PartialType(CreateBusinessDto) {}

/** Critères de tri exposés publiquement. */
export enum BusinessSort {
  /** Plus récentes d'abord — comportement historique, tri par défaut. */
  RECENT = 'recent',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  /** Meilleur rapport prix / bénéfice net (multiple le plus bas). */
  YIELD = 'yield',
}

export class SearchBusinessesDto {
  /** Recherche plein texte sur le titre, la description et la ville. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(({ value }: { value: string }) => value?.trim())
  q?: string;

  @IsOptional()
  @IsIn(SUPPORTED_COUNTRIES)
  country?: string;

  /** Saisie libre côté vendeur : la comparaison est normalisée côté SQL. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) => value?.trim())
  city?: string;

  @IsOptional()
  @IsEnum(BusinessSector)
  sector?: BusinessSector;

  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

  @IsOptional()
  @IsEnum(BusinessSort)
  sort?: BusinessSort;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minRevenue?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxRevenue?: number;

  // Pas de @Min(0) : filtrer les activités déficitaires est un usage légitime.
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minProfit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxProfit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
