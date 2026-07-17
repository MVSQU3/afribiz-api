import * as Joi from 'joi';

/**
 * Validation des variables d'environnement au démarrage.
 * L'app refuse de démarrer si une variable requise manque ou est invalide.
 *
 * Les variables des intégrations (Cloudinary, SMS, paiement) sont optionnelles
 * pour l'instant — elles deviendront requises quand les épics correspondants
 * seront implémentés (retirer le `.optional()` / ajouter `.required()`).
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),

  // Base de données — soit DATABASE_URL, soit les DB_*
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().port().default(5432),
  DB_USER: Joi.string().default('postgres'),
  DB_PASSWORD: Joi.string().allow('').default('postgres'),
  DB_NAME: Joi.string().default('afribiz'),

  // Auth (requis dès l'épic 1)
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  JWT_REFRESH_TTL: Joi.string().default('30d'),

  // Cloudinary (épic 3)
  CLOUDINARY_CLOUD_NAME: Joi.string().optional(),
  CLOUDINARY_API_KEY: Joi.string().optional(),
  CLOUDINARY_API_SECRET: Joi.string().optional(),

  // Provider SMS (épic 1.3)
  SMS_PROVIDER: Joi.string().valid('mock', 'twilio', 'termii').default('mock'),
  SMS_API_KEY: Joi.string().optional(),

  // Paiement (épic 7)
  PAYMENT_PROVIDER: Joi.string().valid('paystack', 'flutterwave').optional(),
  PAYMENT_SECRET_KEY: Joi.string().optional(),
  PAYMENT_WEBHOOK_SECRET: Joi.string().optional(),

  // Déploiement
  FRONTEND_URL: Joi.string().uri().optional(),

  // Email (épic 4.3)
  EMAIL_PROVIDER: Joi.string().valid('mock', 'resend').default('mock'),
  RESEND_API_KEY: Joi.string().optional(),
});
