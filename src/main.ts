import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  /**
   * Confiance accordée au reverse proxy.
   *
   * La limitation de débit compte par adresse IP : derrière nginx ou Coolify,
   * `req.ip` est celle du proxy, donc **tout le trafic partagerait un seul
   * compteur** et l'API se bloquerait elle-même. Activer TRUST_PROXY fait lire
   * l'IP réelle dans X-Forwarded-For.
   *
   * Désactivé par défaut : si l'app est exposée en direct, faire confiance à
   * cet en-tête permettrait à n'importe qui de forger son IP et de contourner
   * tous les quotas. À mettre à 1 (ou au nombre de proxys traversés) en prod.
   */
  const trustProxy = config.get<number>('trustProxy') ?? 0;
  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  } else {
    new Logger('Bootstrap').warn(
      "TRUST_PROXY=0 : la limitation de débit compte sur l'IP de connexion directe. " +
        'Derrière un reverse proxy, mettre TRUST_PROXY=1.',
    );
  }

  // En prod, restreindre CORS au domaine du front (FRONTEND_URL)
  const frontendUrl = process.env.FRONTEND_URL;
  app.enableCors({ origin: frontendUrl ?? true, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  await app.listen(config.get<number>('port') ?? 3001);
}
void bootstrap();
