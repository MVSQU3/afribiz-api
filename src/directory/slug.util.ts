/** Longueur de la colonne `slug` — la génération ne doit jamais la dépasser. */
export const SLUG_MAX_LENGTH = 80;

/**
 * Repli lorsqu'un nom ne laisse aucun caractère exploitable.
 *
 * Le cas n'est pas théorique : un nom entièrement en arabe ou en amharique est
 * légitime dans l'annuaire mais ne produit aucun caractère ASCII. Mieux vaut
 * `saas-2` qu'une chaîne vide, qui violerait la contrainte d'unicité au
 * deuxième nom dans le même cas.
 */
const FALLBACK_SLUG = 'saas';

/**
 * Réduit un nom à un identifiant d'URL : minuscules, ASCII, tirets.
 *
 * Les diacritiques sont décomposés puis retirés — « Sénégal Télécom » devient
 * « senegal-telecom » plutôt que « s-n-gal-t-l-com », ce qu'un simple filtre
 * `[^a-z0-9]` produirait.
 */
export function slugify(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug === '' ? FALLBACK_SLUG : truncate(slug, SLUG_MAX_LENGTH);
}

/**
 * Coupe à `max` sans laisser de tiret en fin de chaîne.
 *
 * Un slug tronqué au milieu d'un mot reste lisible ; un slug terminé par un
 * tiret a l'air cassé et se dédoublerait au moment d'ajouter un suffixe.
 */
function truncate(slug: string, max: number): string {
  return slug.length <= max ? slug : slug.slice(0, max).replace(/-+$/, '');
}

/**
 * Produit un slug libre à partir d'un nom.
 *
 * La disponibilité est déléguée à l'appelant (`isTaken`) plutôt que testée ici
 * avec un dépôt TypeORM : la fonction reste pure et testable, et le service
 * garde la main sur la requête — notamment pour ignorer l'entrée en cours
 * d'édition lors d'un renommage.
 *
 * Attention : entre la vérification et l'insertion, une autre requête peut
 * prendre le slug. La contrainte `unique` en base reste la garantie finale,
 * cette fonction ne fait qu'éviter le conflit dans le cas courant.
 *
 * @param name    Nom du logiciel, tel que saisi.
 * @param isTaken Renvoie `true` si le slug est déjà utilisé.
 */
export async function generateUniqueSlug(
  name: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const base = slugify(name);

  if (!(await isTaken(base))) return base;

  // `-2` d'abord : le premier doublon de « wave » donne « wave-2 », ce qui se
  // lit mieux que « wave-1 » alors qu'aucun « wave-1 » n'existe.
  for (let suffix = 2; suffix <= 50; suffix++) {
    const candidate = withSuffix(base, `-${suffix}`);
    if (!(await isTaken(candidate))) return candidate;
  }

  // Cinquante homonymes signalent un nom trop générique ou un envoi en boucle :
  // on cesse de compter et on tire un suffixe aléatoire, plutôt que d'itérer
  // indéfiniment sur une table qui grossit.
  return withSuffix(base, `-${Math.random().toString(36).slice(2, 8)}`);
}

/** Ajoute un suffixe en rognant la base pour tenir dans la colonne. */
function withSuffix(base: string, suffix: string): string {
  return truncate(base, SLUG_MAX_LENGTH - suffix.length) + suffix;
}
