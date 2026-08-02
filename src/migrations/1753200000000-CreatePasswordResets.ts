import { MigrationInterface, QueryRunner } from 'typeorm';

/** Jetons de réinitialisation de mot de passe (hachés, à usage unique). */
export class CreatePasswordResets1753200000000 implements MigrationInterface {
  name = 'CreatePasswordResets1753200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "password_resets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "tokenHash" character varying NOT NULL,
        "expiresAt" TIMESTAMP NOT NULL,
        "usedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_password_resets" PRIMARY KEY ("id"),
        CONSTRAINT "FK_password_resets_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_password_resets_tokenHash" ON "password_resets" ("tokenHash")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_password_resets_userId" ON "password_resets" ("userId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "password_resets"`);
  }
}
