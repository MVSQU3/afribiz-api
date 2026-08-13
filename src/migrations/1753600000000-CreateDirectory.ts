import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Annuaire éditorial des SaaS africains.
 *
 * Table autonome : aucune clé étrangère vers `businesses` ni vers `users`. Les
 * entreprises recensées ne sont pas forcément en vente et n'ont pas de compte
 * ici — les rattacher à une annonce ou à un vendeur créerait un lien que le
 * produit ne veut justement pas.
 *
 * Écrite à la main plutôt que générée : `migration:generate` diffe tout le
 * schéma et proposait de renommer chaque index et chaque contrainte du dépôt
 * en identifiant haché, parce que les migrations existantes portent des noms
 * explicites.
 */
export class CreateDirectory1753600000000 implements MigrationInterface {
  name = 'CreateDirectory1753600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "directory_category_enum" AS ENUM('fintech', 'logistics', 'health', 'agritech', 'edtech', 'hr', 'commerce', 'devtools')`,
    );
    await queryRunner.query(
      `CREATE TYPE "directory_status_enum" AS ENUM('pending', 'published', 'rejected')`,
    );

    await queryRunner.query(`
      CREATE TABLE "directory" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "slug" character varying(80) NOT NULL,
        "name" character varying(120) NOT NULL,
        "website" character varying(255) NOT NULL,
        "descriptionFr" text NOT NULL,
        "descriptionEn" text NOT NULL,
        "category" "directory_category_enum" NOT NULL,
        "subcategory" character varying(80),
        "country" character varying(2) NOT NULL,
        "city" character varying(80),
        "foundedYear" integer,
        "isVerified" boolean NOT NULL DEFAULT false,
        "status" "directory_status_enum" NOT NULL DEFAULT 'pending',
        "submitterEmail" character varying(180),
        "moderationNote" text,
        "position" integer NOT NULL DEFAULT 0,
        "publishedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_directory" PRIMARY KEY ("id")
      )
    `);

    // Le slug est l'adresse publique de la fiche, le site sa clé de
    // dédoublonnage : deux propositions du même logiciel sous des noms
    // différents doivent se heurter à la base, pas passer entre les mailles.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_directory_slug" ON "directory" ("slug")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_directory_website" ON "directory" ("website")`,
    );

    // Index unique de lecture : la liste publique filtre sur le statut, puis
    // éventuellement sur le pays et la catégorie. `status` en tête sert aussi
    // la file de modération, qui n'interroge que lui.
    await queryRunner.query(
      `CREATE INDEX "IDX_directory_status_country_category" ON "directory" ("status", "country", "category")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "directory"`);
    await queryRunner.query(`DROP TYPE "directory_status_enum"`);
    await queryRunner.query(`DROP TYPE "directory_category_enum"`);
  }
}
