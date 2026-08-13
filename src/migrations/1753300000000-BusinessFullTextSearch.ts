import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Recherche plein texte sur les annonces.
 *
 * Deux précautions :
 *
 * 1. `unaccent()` est déclarée STABLE, pas IMMUTABLE — Postgres refuse donc de
 *    l'utiliser directement dans une expression d'index. On passe par un
 *    wrapper immuable (`afriqueexit_unaccent`) qui fige le dictionnaire utilisé.
 *    Sans accents normalisés, « supermarche » ne trouverait pas
 *    « supermarché », ce qui est rédhibitoire sur un catalogue francophone.
 *
 * 2. L'expression indexée doit être **strictement identique** à celle du
 *    WHERE pour que l'index GIN soit utilisé — elle est donc dupliquée à
 *    l'identique dans `BusinessesService` (constante SEARCH_VECTOR).
 */
export class BusinessFullTextSearch1753300000000 implements MigrationInterface {
  name = 'BusinessFullTextSearch1753300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent`);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION afriqueexit_unaccent(text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      STRICT
      PARALLEL SAFE
      AS $$ SELECT public.unaccent('public.unaccent', $1) $$
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_businesses_fulltext" ON "businesses"
      USING GIN (
        to_tsvector(
          'french',
          afriqueexit_unaccent(
            coalesce("title", '') || ' ' ||
            coalesce("description", '') || ' ' ||
            coalesce("city", '')
          )
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_businesses_fulltext"`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS afriqueexit_unaccent(text)`);
    // L'extension n'est pas supprimée : d'autres objets pourraient en dépendre.
  }
}
