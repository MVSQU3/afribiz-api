import { UserRole } from '../users/user.entity';

export interface JwtPayload {
  sub: string; // user id
  role: UserRole;
  type: 'access' | 'refresh';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
