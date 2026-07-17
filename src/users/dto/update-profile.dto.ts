import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UserLanguage } from '../user.entity';
import { SUPPORTED_COUNTRIES } from '../../auth/dto/register.dto';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  firstName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  lastName?: string;

  @IsOptional()
  @IsIn(SUPPORTED_COUNTRIES)
  country?: string;

  @IsOptional()
  @IsEnum(UserLanguage)
  language?: UserLanguage;
}
