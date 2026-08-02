import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../notification-channel.interface';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/** Délai au-delà duquel on abandonne un envoi — le cron repassera. */
const SEND_TIMEOUT_MS = 10_000;

@Injectable()
export class MockEmailProvider implements NotificationChannel {
  private readonly logger = new Logger(MockEmailProvider.name);

  send(to: string, subject: string, content: string): Promise<void> {
    this.logger.log(`[MOCK EMAIL] To: ${to} | Subject: ${subject}`);
    this.logger.debug(`Content:\n${content}`);
    return Promise.resolve();
  }
}

/**
 * Envoi via l'API HTTP de Resend (https://resend.com/docs/api-reference/emails/send-email).
 * On utilise `fetch` (natif depuis Node 18) plutôt que le SDK : la surface
 * utilisée se limite à un POST, inutile d'ajouter une dépendance.
 *
 * `send()` **lève** en cas d'échec : c'est l'appelant qui décide quoi en faire.
 * Ne jamais retomber en silence — c'est précisément ce que faisait le stub
 * précédent, qui perdait toutes les notifications en production.
 */
@Injectable()
export class ResendEmailProvider implements NotificationChannel {
  private readonly logger = new Logger(ResendEmailProvider.name);
  private readonly apiKey: string;
  private readonly from: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('email.apiKey') ?? '';
    this.from = this.configService.get<string>('email.from') ?? '';
    // Joi rend les deux obligatoires quand EMAIL_PROVIDER=resend ; ce garde-fou
    // ne sert que si le provider est instancié hors du cycle de validation.
    if (!this.apiKey || !this.from) {
      throw new Error(
        'ResendEmailProvider requires RESEND_API_KEY and EMAIL_FROM to be set',
      );
    }
  }

  async send(to: string, subject: string, content: string): Promise<void> {
    let response: Response;
    try {
      response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [to],
          subject,
          text: content,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch (error) {
      // Réseau coupé, DNS, timeout…
      throw new Error(
        `Resend request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(
        `Resend responded ${response.status}: ${body.slice(0, 500)}`,
      );
    }

    const { id } = (await response.json().catch(() => ({}))) as { id?: string };
    this.logger.log(`Email envoyé à ${to} (resend id: ${id ?? 'inconnu'})`);
  }
}

export const EmailProvider = {
  provide: 'EMAIL_PROVIDER',
  useFactory: (configService: ConfigService) => {
    const provider = configService.get<string>('email.provider');
    return provider === 'resend'
      ? new ResendEmailProvider(configService)
      : new MockEmailProvider();
  },
  inject: [ConfigService],
};
