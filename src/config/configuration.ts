/**
 * Config typée et hiérarchique, accessible via ConfigService.
 * Ex. : configService.get<number>('port'), get('database.host'), get('sms.provider')
 */
export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3001', 10),

  database: {
    url: process.env.DATABASE_URL,
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    name: process.env.DB_NAME ?? 'afriqueexit',
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },

  sms: {
    provider: process.env.SMS_PROVIDER ?? 'mock',
    apiKey: process.env.SMS_API_KEY,
  },

  payment: {
    provider: process.env.PAYMENT_PROVIDER,
    secretKey: process.env.PAYMENT_SECRET_KEY,
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET,
  },

  email: {
    provider: process.env.EMAIL_PROVIDER ?? 'mock',
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM,
  },

  /** URL publique du front, utilisée dans les liens envoyés par email. */
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',

  /**
   * Nombre de reverse proxys devant l'API (0 = exposition directe).
   * Conditionne la lecture de X-Forwarded-For, dont dépend la limitation de
   * débit pour identifier le vrai client.
   */
  trustProxy: parseInt(process.env.TRUST_PROXY ?? '0', 10),
});
