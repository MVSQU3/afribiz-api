/**
 * Quotas de requêtes, centralisés pour rester lisibles d'un coup d'œil.
 *
 * ⚠ Calibrage volontairement large. Le throttler compte **par adresse IP**, or
 * une grande partie du trafic visé (Afrique de l'Ouest, mobile) passe par du
 * CGNAT : des centaines d'abonnés d'un même opérateur partagent une seule IP
 * publique, et un cybercafé encore plus. Des seuils « sécurité » stricts
 * bloqueraient des utilisateurs légitimes en masse. Ces valeurs visent donc
 * l'abus grossier (script, bombardement d'emails), pas l'attaque ciblée : la
 * protection par compte se joue ailleurs (verrouillage après N échecs, délai
 * entre deux emails de réinitialisation).
 */

const MINUTE = 60_000;
const QUARTER_HOUR = 15 * MINUTE;
const HOUR = 60 * MINUTE;

/** Plafond global, appliqué à toutes les routes. */
export const THROTTLE_DEFAULT = { ttl: MINUTE, limit: 120 };

/** Connexion — le coût serveur est faible, on laisse de la marge au NAT. */
export const THROTTLE_LOGIN = { default: { ttl: MINUTE, limit: 20 } };

/** Inscription — création de compte, plus rare et plus coûteuse. */
export const THROTTLE_REGISTER = { default: { ttl: HOUR, limit: 30 } };

/**
 * Mot de passe oublié — chaque appel peut déclencher un email. Complété par
 * un délai par compte dans AuthService, insensible au changement d'IP.
 */
export const THROTTLE_FORGOT_PASSWORD = {
  default: { ttl: QUARTER_HOUR, limit: 10 },
};

/** Réinitialisation — le jeton fait 32 octets, le brute force est illusoire. */
export const THROTTLE_RESET_PASSWORD = {
  default: { ttl: QUARTER_HOUR, limit: 20 },
};

/** Signalement — évite qu'un compte noie la file de modération. */
export const THROTTLE_REPORT = { default: { ttl: HOUR, limit: 20 } };

/** Rafraîchissement de jeton — appelé automatiquement par le front. */
export const THROTTLE_REFRESH = { default: { ttl: MINUTE, limit: 30 } };

/**
 * Proposition à l'annuaire — le seul formulaire public qui écrit en base sans
 * compte. Plus serré que le reste : sans identité derrière l'envoi, la file de
 * modération est la première chose qu'un script noierait.
 */
export const THROTTLE_DIRECTORY_SUBMIT = {
  default: { ttl: HOUR, limit: 10 },
};
