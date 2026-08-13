import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Catégories de l'annuaire.
 *
 * Distinctes de `BusinessSector` : celui-ci décrit un commerce à reprendre
 * (commerce, agriculture, restauration…), là où l'annuaire ne recense que des
 * logiciels. Les deux listes n'ont ni le même vocabulaire ni le même usage, et
 * les fusionner obligerait chacune à porter les valeurs de l'autre.
 *
 * Doit rester alignée sur `SAAS_CATEGORIES` côté web.
 */
export enum DirectoryCategory {
  FINTECH = 'fintech',
  LOGISTICS = 'logistics',
  HEALTH = 'health',
  AGRITECH = 'agritech',
  EDTECH = 'edtech',
  HR = 'hr',
  COMMERCE = 'commerce',
  DEVTOOLS = 'devtools',
}

/**
 * Une entrée peut être proposée par le public, puis relue avant d'apparaître.
 *
 * Même politique que les annonces : rien ne se publie automatiquement, sinon
 * l'annuaire devient une cible de référencement. `PENDING` est donc le défaut.
 */
export enum DirectoryStatus {
  PENDING = 'pending',
  PUBLISHED = 'published',
  REJECTED = 'rejected',
}

/**
 * Logiciel recensé dans l'annuaire éditorial.
 *
 * Ces entreprises **ne sont pas forcément en vente** et n'ont aucun lien avec
 * les annonces de cession : pas de relation vers `Business`, pas de vendeur,
 * pas de prix. Un éditeur qui souhaite céder son produit publie une annonce,
 * ce qui reste un objet distinct.
 */
@Entity('directory')
@Index(['status', 'country', 'category'])
export class Directory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Identifiant lisible et stable, utilisé dans les URL publiques.
   *
   * Unique : deux entrées ne peuvent pas se disputer la même adresse.
   */
  @Index({ unique: true })
  @Column({ length: 80 })
  slug: string;

  @Column({ length: 120 })
  name: string;

  /**
   * Site officiel du produit.
   *
   * Unique également : c'est la seule clé qui permette de reconnaître un
   * doublon lorsqu'un même logiciel est proposé deux fois sous des noms
   * légèrement différents.
   */
  @Index({ unique: true })
  @Column({ length: 255 })
  website: string;

  /**
   * Présentation en une phrase, dans chacune des deux langues du site.
   *
   * Deux colonnes plutôt qu'une : la page bascule FR/EN sans rechargement et
   * doit disposer des deux textes en même temps.
   */
  @Column({ type: 'text' })
  descriptionFr: string;

  @Column({ type: 'text' })
  descriptionEn: string;

  @Column({ type: 'enum', enum: DirectoryCategory })
  category: DirectoryCategory;

  /**
   * Précision libre sous la catégorie (« paiement mobile », « RH paie »…).
   *
   * `type` explicite, comme sur toutes les colonnes nullables : le type
   * réfléchi d'un `string | null` est `Object`, que TypeORM ne sait pas
   * traduire en type Postgres.
   */
  @Column({ type: 'varchar', length: 80, nullable: true })
  subcategory: string | null;

  /**
   * Code ISO 3166-1 alpha-2 du pays du siège.
   *
   * Volontairement non restreint aux six pays du marché : l'annuaire couvre
   * tout le continent, alors que les annonces sont limitées aux pays ouverts.
   */
  @Column({ length: 2 })
  country: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  city: string | null;

  @Column({ type: 'int', nullable: true })
  foundedYear: number | null;

  /**
   * L'équipe a confirmé l'entreprise auprès d'une source directe.
   *
   * Distinct de `status` : `PUBLISHED` dit que la fiche est visible,
   * `isVerified` qu'on répond de son contenu — une fiche peut être publiée sur
   * la foi d'un site officiel sans que personne n'ait parlé à l'éditeur.
   */
  @Column({ default: false })
  isVerified: boolean;

  /**
   * Pas d'index dédié : `status` est la colonne de tête de l'index composite
   * déclaré sur la classe, qui sert donc aussi les requêtes filtrant sur le
   * seul statut (liste publique, file de modération). Un second index ne ferait
   * que coûter à chaque écriture.
   */
  @Column({
    type: 'enum',
    enum: DirectoryStatus,
    default: DirectoryStatus.PENDING,
  })
  status: DirectoryStatus;

  /**
   * Email de la personne à l'origine de la proposition.
   *
   * Sert à revenir vers elle en cas de doute et à traiter une demande de
   * retrait ; il n'est jamais exposé publiquement. Nul pour les entrées
   * saisies directement par l'équipe.
   */
  @Column({ type: 'varchar', length: 180, nullable: true })
  submitterEmail: string | null;

  /** Motif de rejet, ou note interne de relecture. */
  @Column({ type: 'text', nullable: true })
  moderationNote: string | null;

  /** Ordre d'affichage manuel — les valeurs hautes remontent. */
  @Column({ type: 'int', default: 0 })
  position: number;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
