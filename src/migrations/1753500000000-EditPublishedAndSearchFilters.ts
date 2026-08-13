import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Édition d'une annonce publiée.
 *
 * `needsReview` marque une annonce modifiée après publication : elle reste
 * visible mais réapparaît dans la file de modération. L'index partiel ne
 * couvre que les lignes à `true` — la file d'attente est un tout petit
 * sous-ensemble du catalogue, indexer les `false` ne servirait à rien.
 */
export class EditPublishedAndSearchFilters1753500000000 implements MigrationInterface {
  name = 'EditPublishedAndSearchFilters1753500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD "needsReview" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_needs_review" ON "businesses" ("needsReview") WHERE "needsReview" = true`,
    );

    // Les filtres par fourchette de CA et de bénéfice balaient des colonnes
    // jusque-là jamais interrogées seules.
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_revenue" ON "businesses" ("annualRevenue")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_profit" ON "businesses" ("netProfit")`,
    );

    // Filtre par ville : comparaison normalisée (sans accent, sans casse), donc
    // index sur l'expression exacte utilisée par la requête.
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_city_normalized" ON "businesses" (afriqueexit_unaccent(lower("city")))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_businesses_city_normalized"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_businesses_profit"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_businesses_revenue"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_businesses_needs_review"`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "needsReview"`,
    );
  }
}
