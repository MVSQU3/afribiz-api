import { Injectable, Logger } from '@nestjs/common';
import { SmsProvider } from './sms.provider';

/** Provider de dev : logge le SMS au lieu de l'envoyer. */
@Injectable()
export class MockSmsProvider implements SmsProvider {
  private readonly logger = new Logger('MockSms');

  send(to: string, message: string): Promise<void> {
    this.logger.log(`[SMS → ${to}] ${message}`);
    return Promise.resolve();
  }
}
