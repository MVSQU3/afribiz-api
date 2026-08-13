import { Business } from './entities/business.entity';

/**
 * Génération de l'aperçu de partage (Open Graph / Twitter Card).
 *
 * Pourquoi côté serveur : les robots de WhatsApp, Facebook, Telegram ou
 * LinkedIn **n'exécutent pas le JavaScript**. Des balises posées par React
 * après le montage leur sont invisibles — un lien partagé arriverait nu, sans
 * titre ni image. Le front étant une SPA, c'est nginx qui aiguille ces robots
 * vers cet endpoint pendant que les humains reçoivent l'application.
 *
 * Tout est rendu en une seule fonction pure : elle ne dépend d'aucun contexte
 * HTTP, ce qui la rend testable sans base de données.
 */

/** Devise par pays — dupliqué du front, la valeur ne circule pas par l'API. */
const CURRENCIES: Record<string, string> = {
  CI: 'XOF',
  SN: 'XOF',
  BJ: 'XOF',
  TG: 'XOF',
  NG: 'NGN',
  GH: 'GHS',
};

const COUNTRY_NAMES: Record<string, string> = {
  CI: "Côte d'Ivoire",
  SN: 'Sénégal',
  BJ: 'Bénin',
  TG: 'Togo',
  NG: 'Nigeria',
  GH: 'Ghana',
};

const SECTOR_NAMES: Record<string, string> = {
  commerce: 'Commerce',
  tech: 'Tech',
  agriculture: 'Agriculture',
  restauration: 'Restauration',
  services: 'Services',
  industrie: 'Industrie',
};

/**
 * Échappement HTML.
 *
 * Le titre et la description proviennent du vendeur : sans échappement, une
 * annonce nommée `"><script>…` injecterait du code dans la page servie. Les
 * apostrophes et guillemets comptent autant que les chevrons, puisque ces
 * valeurs finissent dans des attributs `content="…"`.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Tronque proprement sur un mot, pour tenir dans un aperçu. */
export function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function formatAmount(value: string | number, country: string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: CURRENCIES[country] ?? 'XOF',
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Image d'aperçu : 1200×630 est le format attendu par toutes les plateformes.
 * `f_jpg` est explicite — WhatsApp gère mal le WebP. Le noir et blanc est celui
 * du design system, l'aperçu doit rester reconnaissable comme Afriqueexit.
 */
export function previewImageUrl(business: Business): string | null {
  const image =
    business.images?.find((i) => i.isPrimary) ?? business.images?.[0] ?? null;
  if (!image?.url) return null;
  return image.url.replace(
    '/upload/',
    '/upload/w_1200,h_630,c_fill,e_grayscale,f_jpg,q_auto/',
  );
}

/** Titre de l'aperçu : ce qui accroche dans la conversation WhatsApp. */
export function previewTitle(business: Business): string {
  const place = [
    business.city,
    COUNTRY_NAMES[business.country] ?? business.country,
  ]
    .filter(Boolean)
    .join(', ');
  return truncate(`${business.title} · ${place}`, 90);
}

/** Description : le prix d'abord, c'est la première question de l'acheteur. */
export function previewDescription(business: Business): string {
  const parts = [
    formatAmount(business.askingPrice, business.country),
    SECTOR_NAMES[business.sector] ?? business.sector,
    `CA ${formatAmount(business.annualRevenue, business.country)}`,
    `bénéfice ${formatAmount(business.netProfit, business.country)}`,
    `${business.employees} employés`,
  ];
  return truncate(`${parts.join(' · ')} — ${business.description}`, 200);
}

export interface PreviewMeta {
  title: string;
  description: string;
  imageUrl: string | null;
  canonicalUrl: string;
}

/**
 * Document HTML minimal servi aux robots. Il contient aussi une redirection
 * vers l'URL réelle : certains robots suivent le lien, et un humain qui
 * atterrirait ici par accident ne doit pas rester bloqué sur une page nue.
 */
export function renderSharePreview(meta: PreviewMeta): string {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const url = escapeHtml(meta.canonicalUrl);
  const image = meta.imageUrl ? escapeHtml(meta.imageUrl) : null;

  const imageTags = image
    ? `
  <meta property="og:image" content="${image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:image" content="${image}" />
  <meta name="twitter:card" content="summary_large_image" />`
    : `
  <meta name="twitter:card" content="summary" />`;

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Afriqueexit" />
  <meta property="og:locale" content="fr_FR" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${url}" />${imageTags}
  <meta http-equiv="refresh" content="0; url=${url}" />
</head>
<body>
  <h1>${title}</h1>
  <p>${description}</p>
  <p><a href="${url}">Voir l'annonce sur Afriqueexit</a></p>
</body>
</html>
`;
}

/** Aperçu générique — annonce introuvable, retirée, ou racine du site. */
export function renderDefaultPreview(canonicalUrl: string): string {
  return renderSharePreview({
    title: 'Afriqueexit — Trouvez le business à reprendre en Afrique',
    description:
      "Annonces vérifiées de cession d'entreprise en Afrique de l'Ouest : chiffres réels, contact direct avec le vendeur, six pays.",
    imageUrl: null,
    canonicalUrl,
  });
}

/** Assemble l'aperçu d'une annonce publiée. */
export function buildBusinessPreview(
  business: Business,
  frontendUrl: string,
): string {
  const base = frontendUrl.replace(/\/+$/, '');
  return renderSharePreview({
    title: previewTitle(business),
    description: previewDescription(business),
    imageUrl: previewImageUrl(business),
    canonicalUrl: `${base}/businesses/${business.id}`,
  });
}
