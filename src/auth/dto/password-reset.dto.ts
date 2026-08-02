import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class ForgotPasswordDto {
  /** Email ou téléphone international — même clé que le login. */
  @IsString()
  @IsNotEmpty()
  @Transform(({ value }: { value: string }) => value?.trim())
  identifier: string;
}

export class ResetPasswordDto {
  /** Jeton en clair reçu par email (jamais stocké tel quel côté serveur). */
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @MinLength(8)
  password: string;
}
