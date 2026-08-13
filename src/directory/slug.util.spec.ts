import { SLUG_MAX_LENGTH, generateUniqueSlug, slugify } from './slug.util';

/** Fabrique un `isTaken` à partir de la liste des slugs déjà pris. */
function taken(...slugs: string[]) {
  const set = new Set(slugs);
  return (slug: string) => Promise.resolve(set.has(slug));
}

const free = () => Promise.resolve(false);

describe('slugify', () => {
  it('met en minuscules et relie les mots par des tirets', () => {
    expect(slugify('Wave Mobile Money')).toBe('wave-mobile-money');
  });

  it('retire les diacritiques sans découper le mot', () => {
    expect(slugify('Sénégal Télécom')).toBe('senegal-telecom');
    expect(slugify('Côte d’Ivoire Pay')).toBe('cote-d-ivoire-pay');
  });

  it('réduit les séparateurs consécutifs à un seul tiret', () => {
    expect(slugify('Paie  &  RH — Afrique')).toBe('paie-rh-afrique');
  });

  it('ne laisse pas de tiret en tête ni en fin', () => {
    expect(slugify('  ...Kobo!  ')).toBe('kobo');
  });

  it('retombe sur une valeur par défaut quand rien n’est exploitable', () => {
    expect(slugify('日本語')).toBe('saas');
    expect(slugify('!!!')).toBe('saas');
  });

  it('tronque à la longueur de la colonne, sans tiret final', () => {
    const slug = slugify('a'.repeat(100));
    expect(slug).toHaveLength(SLUG_MAX_LENGTH);

    const cut = slugify(`${'b'.repeat(SLUG_MAX_LENGTH - 1)} suite`);
    expect(cut.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(cut.endsWith('-')).toBe(false);
  });
});

describe('generateUniqueSlug', () => {
  it('renvoie le slug nu quand il est libre', async () => {
    await expect(generateUniqueSlug('Wave', free)).resolves.toBe('wave');
  });

  it('suffixe à partir de 2 au premier doublon', async () => {
    await expect(generateUniqueSlug('Wave', taken('wave'))).resolves.toBe(
      'wave-2',
    );
  });

  it('continue de compter tant que les suffixes sont pris', async () => {
    await expect(
      generateUniqueSlug('Wave', taken('wave', 'wave-2', 'wave-3')),
    ).resolves.toBe('wave-4');
  });

  it('reste dans la longueur de colonne une fois suffixé', async () => {
    const long = 'c'.repeat(100);
    const slug = await generateUniqueSlug(long, taken(slugify(long)));

    expect(slug.length).toBeLessThanOrEqual(SLUG_MAX_LENGTH);
    expect(slug.endsWith('-2')).toBe(true);
  });

  it('bascule sur un suffixe aléatoire au-delà de cinquante homonymes', async () => {
    // Tout ce qui commence par « wave » est pris : la boucle ne peut pas aboutir.
    const slug = await generateUniqueSlug('Wave', (s) =>
      Promise.resolve(s.startsWith('wave')),
    );

    expect(slug).toMatch(/^wave-[a-z0-9]{1,6}$/);
    expect(slug).not.toMatch(/^wave-\d+$/);
  });

  it('ne consulte la disponibilité qu’une fois quand le slug est libre', async () => {
    const isTaken = jest.fn().mockResolvedValue(false);
    await generateUniqueSlug('Kobo', isTaken);

    expect(isTaken).toHaveBeenCalledTimes(1);
    expect(isTaken).toHaveBeenCalledWith('kobo');
  });
});
