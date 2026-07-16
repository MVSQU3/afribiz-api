import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration initiale vide — valide la chaîne de migrations.
 * Active l'extension uuid pour les PK UUID à venir.
 */
export class Init1752600000000 implements MigrationInterface {
  name = 'Init1752600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // no-op : on ne supprime pas l'extension
  }
}
