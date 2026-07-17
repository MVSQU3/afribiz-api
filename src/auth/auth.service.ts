import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StringValue } from 'ms';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { UsersService } from '../users/users.service';
import { User } from '../users/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthTokens, JwtPayload } from './jwt.types';

const BCRYPT_ROUNDS = 12;

type SafeUser = Omit<User, 'passwordHash'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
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
    let user: User | null = null;
    if (dto.identifier.includes('@')) {
      user = await this.users.findByEmail(dto.identifier);
    } else {
      const phone = parsePhoneNumberFromString(dto.identifier);
      if (phone?.isValid()) {
        user = await this.users.findByPhone(phone.number);
      }
    }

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
