/**
 * Interface d'envoi SMS — permet de changer de provider (Twilio, Termii...)
 * sans toucher au reste du code. Le provider actif est choisi via SMS_PROVIDER.
 */
export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export interface SmsProvider {
  send(to: string, message: string): Promise<void>;
}
