import { Business } from './entities/business.entity';
import {
  buildBusinessPreview,
  escapeHtml,
  previewDescription,
  previewImageUrl,
  previewTitle,
  renderDefaultPreview,
  truncate,
} from './share-preview.template';

const base = {
  id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  title: 'Supermarché de quartier',
  description:
    'Commerce de proximité installé depuis neuf ans, clientèle fidèle.',
  city: 'Abidjan',
  country: 'CI',
  sector: 'commerce',
  businessType: 'physical',
  askingPrice: '45000000.00',
  annualRevenue: '82000000.00',
  netProfit: '14000000.00',
  employees: 12,
  foundedYear: 2016,
  images: [
    {
      id: 'img-1',
      url: 'https://res.cloudinary.com/demo/image/upload/v1/afriqueexit/photo.jpg',
      isPrimary: true,
      position: 0,
    },
  ],
} as unknown as Business;

const withOverrides = (overrides: Partial<Business>): Business => ({
  ...base,
  ...overrides,
});

describe("Aperçu de partage d'une annonce", () => {
  const FRONT = 'https://afriqueexit.africa';

  describe('échappement du contenu vendeur', () => {
    it('neutralise les caractères qui casseraient le HTML', () => {
      expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
        '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
      );
      expect(escapeHtml("L'atelier & Cie")).toBe('L&#39;atelier &amp; Cie');
    });

    it("n'injecte pas de balise depuis le titre d'une annonce", () => {
      const html = buildBusinessPreview(
        withOverrides({
          title: '"><script>fetch("//evil.test")</script><meta x="',
        }),
        FRONT,
      );

      // Aucune balise script ne doit exister dans le document rendu.
      expect(html).not.toMatch(/<script/i);
      // Et l'attribut content ne doit pas pouvoir être refermé prématurément.
      expect(html).not.toMatch(/content="[^"]*"[^/>]*>/);
      expect(html).toContain('&lt;script&gt;');
    });

    it("n'injecte pas de balise depuis la description", () => {
      const html = buildBusinessPreview(
        withOverrides({ description: '</title><img src=x onerror=alert(1)>' }),
        FRONT,
      );
      expect(html).not.toMatch(/<img/i);
      expect(html).toContain('&lt;/title&gt;');
    });
  });

  describe('contenu de l’aperçu', () => {
    it('titre : intitulé, ville et pays', () => {
      expect(previewTitle(base)).toBe(
        "Supermarché de quartier · Abidjan, Côte d'Ivoire",
      );
    });

    it('description : le prix en premier', () => {
      expect(previewDescription(base)).toMatch(/^45\s?000\s?000\s?F\s?CFA/);
      expect(previewDescription(base)).toContain('Commerce');
      expect(previewDescription(base)).toContain('12 employés');
    });

    it('reste dans les limites affichées par les plateformes', () => {
      const long = withOverrides({
        title: 'Groupe de sociétés '.repeat(20),
        description: 'Description très détaillée. '.repeat(50),
      });
      expect(previewTitle(long).length).toBeLessThanOrEqual(91);
      expect(previewDescription(long).length).toBeLessThanOrEqual(201);
    });

    it('coupe sur un mot entier', () => {
      expect(truncate('un deux trois quatre cinq', 14)).toBe('un deux trois…');
    });

    it('utilise la devise du pays de l’annonce', () => {
      expect(previewDescription(withOverrides({ country: 'NG' }))).toContain(
        'NGN',
      );
      expect(previewDescription(withOverrides({ country: 'GH' }))).toContain(
        'GHS',
      );
    });
  });

  describe('image', () => {
    it('demande un 1200×630 en noir et blanc à Cloudinary', () => {
      expect(previewImageUrl(base)).toBe(
        'https://res.cloudinary.com/demo/image/upload/w_1200,h_630,c_fill,e_grayscale,f_jpg,q_auto/v1/afriqueexit/photo.jpg',
      );
    });

    it('retient l’image principale, pas la première venue', () => {
      const business = withOverrides({
        images: [
          {
            id: 'a',
            url: 'https://res.cloudinary.com/demo/image/upload/v1/a.jpg',
            isPrimary: false,
            position: 0,
          },
          {
            id: 'b',
            url: 'https://res.cloudinary.com/demo/image/upload/v1/b.jpg',
            isPrimary: true,
            position: 1,
          },
        ],
      } as unknown as Partial<Business>);
      expect(previewImageUrl(business)).toContain('/b.jpg');
    });

    it('bascule sur un aperçu sans image quand l’annonce n’en a pas', () => {
      const html = buildBusinessPreview(withOverrides({ images: [] }), FRONT);
      expect(previewImageUrl(withOverrides({ images: [] }))).toBeNull();
      expect(html).not.toContain('og:image');
      expect(html).toContain('name="twitter:card" content="summary"');
    });
  });

  describe('balises', () => {
    const html = buildBusinessPreview(base, FRONT);

    it('porte les balises attendues par les plateformes', () => {
      expect(html).toContain('property="og:title"');
      expect(html).toContain('property="og:description"');
      expect(html).toContain('property="og:image"');
      expect(html).toContain(
        'name="twitter:card" content="summary_large_image"',
      );
      expect(html).toContain('property="og:site_name" content="Afriqueexit"');
    });

    it('pointe vers l’URL du front, pas celle de l’API', () => {
      expect(html).toContain(
        `content="https://afriqueexit.africa/businesses/${base.id}"`,
      );
      expect(html).toContain(
        `<link rel="canonical" href="https://afriqueexit.africa/businesses/${base.id}" />`,
      );
    });

    it('supprime la barre finale de FRONTEND_URL', () => {
      expect(buildBusinessPreview(base, 'https://afriqueexit.africa/')).toContain(
        'https://afriqueexit.africa/businesses/',
      );
      expect(
        buildBusinessPreview(base, 'https://afriqueexit.africa/'),
      ).not.toContain('afriqueexit.africa//businesses');
    });

    it('redirige le visiteur humain vers la vraie page', () => {
      expect(html).toMatch(/http-equiv="refresh"/);
    });
  });

  it("produit un aperçu générique quand l'annonce est introuvable", () => {
    const html = renderDefaultPreview(FRONT);
    expect(html).toContain('Afriqueexit');
    expect(html).not.toContain('og:image');
  });
});
