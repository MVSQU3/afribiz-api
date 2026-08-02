import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, MoreThan, Repository } from 'typeorm';
import type { StringValue } from 'ms';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { UsersService } from '../users/users.service';
import { User, UserLanguage } from '../users/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';
import { PasswordReset } from './entities/password-reset.entity';
import { NotificationChannel } from '../notifications/channels/notification-channel.interface';
import { fr } from '../notifications/templates/fr';
import { en } from '../notifications/templates/en';
import { AuthTokens, JwtPayload } from './jwt.types';

const BCRYPT_ROUNDS = 12;

/** Durée de vie d'un lien de réinitialisation. */
const RESET_TTL_MINUTES = 60;

/** Délai imposé entre deux emails de réinitialisation pour un même compte. */
const RESET_COOLDOWN_MINUTES = 2;

type SafeUser = Omit<User, 'passwordHash'>;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(PasswordReset)
    private readonly resets: Repository<PasswordReset>,
    @Inject('EMAIL_PROVIDER')
    private readonly email: NotificationChannel,
  ) {}

  async register(dto: RegisterDto): Promise<SafeUser> {
    const phone = parsePhoneNumberFromString(dto.phone);
    if (!phone || !phone.isValid()) {
      throw new BadRequestException({
        code: 'INVALID_PHONE',
        message: 'Phone number must be valid and in international format (e.g. +2250701020304)',
      });
    }
    const e164 = phone.number;

    if (await this.users.findByEmail(dto.email)) {
      throw new ConflictException({
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists',
      });
    }
    if (await this.users.findByPhone(e164)) {
      throw new ConflictException({
        code: 'PHONE_TAKEN',
        message: 'An account with this phone number already exists',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.users.create({
      email: dto.email,
      phone: e164,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      country: dto.country,
      language: dto.language,
    });

    return this.toSafe(user);
  }

  async login(dto: LoginDto): Promise<AuthTokens & { user: SafeUser }> {
    // identifier = email ou téléphone
    const user = await this.findByIdentifier(dto.identifier);

    // Recharger avec le hash (exclu des SELECT par défaut)
    const withHash = user
      ? await this.users.findByIdWithPassword(user.id)
      : null;

    const valid =
      withHash && (await bcrypt.compare(dto.password, withHash.passwordHash));
    if (!valid) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email/phone or password',
      });
    }

    if (withHash.isSuspended) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'This account has been suspended',
      });
    }

    const tokens = await this.issueTokens(withHash);
    return { ...tokens, user: this.toSafe(withHash) };
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid or expired refresh token',
      });
    }
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Not a refresh token',
      });
    }
    const user = await this.users.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: 'User no longer exists',
      });
    }
    return this.issueTokens(user);
  }

  // ---------- Réinitialisation de mot de passe ----------

  /**
   * Demande de réinitialisation.
   *
   * Répond **toujours** la même chose, que le compte existe ou non : sinon
   * l'endpoint devient un oracle permettant d'énumérer les comptes. Un échec
   * d'envoi d'email est loggé mais n'est pas remonté à l'appelant, pour la
   * même raison.
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ ok: true }> {
    const user = await this.findByIdentifier(dto.identifier);

    if (user && !user.isSuspended && !(await this.isInResetCooldown(user.id))) {
      // Un seul lien valide à la fois : les précédents sont neutralisés.
      await this.resets.update(
        { userId: user.id, usedAt: IsNull() },
        { usedAt: new Date() },
      );

      const token = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000);
      await this.resets.save(
        this.resets.create({ userId: user.id, tokenHash: hashToken(token), expiresAt }),
      );

      const frontendUrl = (
        this.config.get<string>('frontendUrl') ?? 'http://localhost:5173'
      ).replace(/\/+$/, '');
      const resetUrl = `${frontendUrl}/reset-password?token=${token}`;
      const template = user.language === UserLanguage.EN ? en : fr;

      try {
        await this.email.send(
          user.email,
          template.passwordResetSubject(),
          template.passwordResetBody(resetUrl, RESET_TTL_MINUTES),
        );
      } catch (error) {
        this.logger.error(
          `Échec de l'envoi du lien de réinitialisation à l'utilisateur ${user.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }

    // Purge opportuniste des jetons expirés — évite une tâche planifiée dédiée.
    await this.resets.delete({ expiresAt: LessThan(new Date()) });

    return { ok: true };
  }

  /** Consomme un jeton et remplace le mot de passe. */
  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const reset = await this.resets.findOne({
      where: { tokenHash: hashToken(dto.token), usedAt: IsNull() },
    });

    if (!reset || reset.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'This reset link is invalid or has expired',
      });
    }

    const user = await this.users.findById(reset.userId);
    if (!user) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'This reset link is invalid or has expired',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    await this.users.update(user.id, { passwordHash });

    // Usage unique, et on neutralise les éventuels autres jetons du compte.
    await this.resets.update({ userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });

    // NB : les refresh tokens déjà émis restent valides — il n'existe pas
    // encore de mécanisme de révocation (cf. pièges connus).
    return { ok: true };
  }

  /**
   * Délai minimal entre deux emails de réinitialisation pour un même compte.
   *
   * Complète la limitation de débit par IP, qu'un attaquant contourne en
   * changeant d'adresse : ici c'est la **boîte de la victime** qu'on protège du
   * bombardement, et le quota d'envoi du fournisseur d'emails avec.
   *
   * Le refus est silencieux — l'appelant reçoit la même réponse que d'habitude,
   * sinon l'endpoint redeviendrait un oracle d'existence de compte.
   */
  private async isInResetCooldown(userId: string): Promise<boolean> {
    const since = new Date(Date.now() - RESET_COOLDOWN_MINUTES * 60_000);
    const recent = await this.resets.count({
      where: { userId, createdAt: MoreThan(since) },
    });
    if (recent > 0) {
      this.logger.warn(
        `Demande de réinitialisation ignorée pour ${userId} : moins de ${RESET_COOLDOWN_MINUTES} min depuis la précédente`,
      );
    }
    return recent > 0;
  }

  /** Résout un utilisateur à partir d'un email ou d'un téléphone. */
  private async findByIdentifier(identifier: string): Promise<User | null> {
    if (identifier.includes('@')) {
      return this.users.findByEmail(identifier);
    }
    const phone = parsePhoneNumberFromString(identifier);
    return phone?.isValid() ? this.users.findByPhone(phone.number) : null;
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const base = { sub: user.id, role: user.role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { ...base, type: 'access' },
        {
          secret: this.config.get<string>('jwt.accessSecret'),
          expiresIn: (this.config.get<string>('jwt.accessTtl') ?? '15m') as StringValue,
        },
      ),
      this.jwt.signAsync(
        { ...base, type: 'refresh' },
        {
          secret: this.config.get<string>('jwt.refreshSecret'),
          expiresIn: (this.config.get<string>('jwt.refreshTtl') ?? '30d') as StringValue,
        },
      ),
    ]);
    return { accessToken, refreshToken };
  }

  private toSafe(user: User): SafeUser {
    const { passwordHash: _, ...safe } = user;
    return safe;
  }
}

/** Le jeton n'est jamais stocké en clair : la base ne contient que ce hash. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
