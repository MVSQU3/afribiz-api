import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../notification-channel.interface';

@Injectable()
export class MockEmailProvider implements NotificationChannel {
  private readonly logger = new Logger(MockEmailProvider.name);

  async send(to: string, subject: string, content: string): Promise<void> {
    this.logger.log(`[MOCK EMAIL] To: ${to} | Subject: ${subject}`);
    this.logger.debug(`Content:\n${content}`);
  }
}

@Injectable()
export class ResendEmailProvider implements NotificationChannel {
  private readonly logger = new Logger(ResendEmailProvider.name);
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('email.apiKey') || '';
    if (!this.apiKey) {
      this.logger.warn('RESEND_API_KEY is not set');
    }
  }

  async send(to: string, subject: string, content: string): Promise<void> {
    this.logger.log(`[RESEND EMAIL] Sending to ${to}...`);
    // Implémentation réelle avec SDK Resend à faire plus tard
    // ex: await resend.emails.send({ from, to, subject, html: content });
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
