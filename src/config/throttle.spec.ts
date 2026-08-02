import 'reflect-metadata';
import {
  THROTTLER_LIMIT,
  THROTTLER_TTL,
} from '@nestjs/throttler/dist/throttler.constants';
import { AuthController } from '../auth/auth.controller';
import { ReportsController } from '../reports/reports.controller';
import {
  THROTTLE_FORGOT_PASSWORD,
  THROTTLE_LOGIN,
  THROTTLE_REGISTER,
  THROTTLE_REPORT,
  THROTTLE_RESET_PASSWORD,
} from './throttle';

/**
 * Ces routes sont les portes ouvertes de l'API (aucune authentification
 * préalable, ou création de données par un simple compte). Un `@Throttle`
 * retiré par inadvertance ne casse aucun test fonctionnel et ne se voit pas en
 * revue : ce test échoue à sa place.
 */
describe('Limitation de débit des routes sensibles', () => {
  const cases = [
    {
      controller: AuthController,
      method: 'register',
      expected: THROTTLE_REGISTER,
    },
    { controller: AuthController, method: 'login', expected: THROTTLE_LOGIN },
    {
      controller: AuthController,
      method: 'forgotPassword',
      expected: THROTTLE_FORGOT_PASSWORD,
    },
    {
      controller: AuthController,
      method: 'resetPassword',
      expected: THROTTLE_RESET_PASSWORD,
    },
    {
      controller: ReportsController,
      method: 'report',
      expected: THROTTLE_REPORT,
    },
  ] as const;

  /**
   * Récupère le handler sans le détacher de son prototype — une référence
   * directe (`Controller.prototype.methode`) déclencherait `unbound-method`.
   */
  const handlerOf = (
    controller: { prototype: object },
    method: string,
  ): object =>
    Object.getOwnPropertyDescriptor(controller.prototype, method)
      ?.value as object;

  it.each(cases)(
    '$controller.name.$method est plafonné',
    ({ controller, method, expected }) => {
      const handler = handlerOf(controller, method);

      expect(Reflect.getMetadata(`${THROTTLER_LIMIT}default`, handler)).toBe(
        expected.default.limit,
      );
      expect(Reflect.getMetadata(`${THROTTLER_TTL}default`, handler)).toBe(
        expected.default.ttl,
      );
    },
  );

  it('laisse GET /auth/me sur le quota global', () => {
    const handler = handlerOf(AuthController, 'me');
    expect(
      Reflect.getMetadata(`${THROTTLER_LIMIT}default`, handler),
    ).toBeUndefined();
  });
});
