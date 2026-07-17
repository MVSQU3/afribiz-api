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
import { Type } from 'class-transformer';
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

export class SearchBusinessesDto {
  @IsOptional()
  @IsIn(SUPPORTED_COUNTRIES)
  country?: string;

  @IsOptional()
  @IsEnum(BusinessSector)
  sector?: BusinessSector;

  @IsOptional()
  @IsEnum(BusinessType)
  businessType?: BusinessType;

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
