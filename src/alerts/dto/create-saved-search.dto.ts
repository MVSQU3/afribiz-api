import { PickType } from '@nestjs/mapped-types';
import {
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { SearchBusinessesDto } from '../../businesses/dto/create-business.dto';

/**
 * Critères mémorisables d'une alerte.
 *
 * Repris de `SearchBusinessesDto` par `PickType` : les règles de validation
 * restent définies à un seul endroit. `page`, `limit` et `sort` en sont exclus
 * — ce sont des paramètres d'affichage, pas des critères de correspondance.
 */
export class SavedSearchCriteriaDto extends PickType(SearchBusinessesDto, [
  'q',
  'country',
  'city',
  'sector',
  'businessType',
  'minPrice',
  'maxPrice',
  'minRevenue',
  'maxRevenue',
  'minProfit',
  'maxProfit',
] as const) {}

export class CreateSavedSearchDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) => value?.trim())
  label: string;

  // @ValidateNested est indispensable : sans lui, class-validator ignore le
  // contenu de l'objet et `whitelist` n'en retire pas les clés inconnues —
  // n'importe quoi finirait tel quel dans la colonne JSONB.
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SavedSearchCriteriaDto)
  criteria?: SavedSearchCriteriaDto;
}
