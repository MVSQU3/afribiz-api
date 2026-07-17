import {
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsString,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserLanguage } from '../../users/user.entity';

/** Pays couverts au lancement (codes ISO 3166-1 alpha-2) */
export const SUPPORTED_COUNTRIES = ['CI', 'SN', 'BJ', 'TG', 'NG', 'GH'] as const;

export class RegisterDto {
  @IsEmail()
  @Transform(({ value }: { value: string }) => value?.toLowerCase().trim())
  email: string;

  /** Format international attendu, ex : +2250701020304 — validé via libphonenumber dans le service */
  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  @IsNotEmpty()
  firstName: string;

  @IsString()
  @IsNotEmpty()
  lastName: string;

  @IsIn(SUPPORTED_COUNTRIES)
  country: string;

  @IsEnum(UserLanguage)
  language: UserLanguage;
}
