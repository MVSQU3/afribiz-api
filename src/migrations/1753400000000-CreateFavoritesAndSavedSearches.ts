import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Boucle de rétention : annonces mises de côté et alertes sur recherche.
 */
export class CreateFavoritesAndSavedSearches1753400000000
  implements MigrationInterface
{
  name = 'CreateFavoritesAndSavedSearches1753400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "favorites" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_favorites" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_favorites_user_business" UNIQUE ("userId", "businessId"),
        CONSTRAINT "FK_favorites_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_favorites_business" FOREIGN KEY ("businessId")
          REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_favorites_user" ON "favorites" ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_favorites_business" ON "favorites" ("businessId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "saved_searches" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "label" character varying NOT NULL,
        "criteria" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "lastNotifiedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "isActive" boolean NOT NULL DEFAULT true,
        "unsubscribeToken" character varying NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_saved_searches" PRIMARY KEY ("id"),
        CONSTRAINT "FK_saved_searches_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_saved_searches_user" ON "saved_searches" ("userId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_saved_searches_token" ON "saved_searches" ("unsubscribeToken")`,
    );
    // Le cron ne balaie que les alertes actives dont l'envoi date d'un moment :
    // l'index composite évite un parcours complet à chaque passage horaire.
    await queryRunner.query(
      `CREATE INDEX "IDX_saved_searches_due" ON "saved_searches" ("isActive", "lastNotifiedAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "saved_searches"`);
    await queryRunner.query(`DROP TABLE "favorites"`);
  }
}
