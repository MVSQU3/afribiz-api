import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SMS_PROVIDER } from './sms.provider';
import { MockSmsProvider } from './mock-sms.provider';

@Module({
  providers: [
    {
      provide: SMS_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('sms.provider');
        switch (provider) {
          // case 'twilio': return new TwilioSmsProvider(config);   // épic 1.3 suite
          // case 'termii': return new TermiiSmsProvider(config);
          default:
            return new MockSmsProvider();
        }
      },
    },
  ],
  exports: [SMS_PROVIDER],
})
export class SmsModule {}
