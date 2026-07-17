import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsers1752700000000 implements MigrationInterface {
  name = 'CreateUsers1752700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "user_role_enum" AS ENUM ('buyer', 'seller', 'admin')`,
    );
    await queryRunner.query(
      `CREATE TYPE "user_language_enum" AS ENUM ('fr', 'en')`,
    );
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" character varying NOT NULL,
        "phone" character varying NOT NULL,
        "passwordHash" character varying NOT NULL,
        "role" "user_role_enum" NOT NULL DEFAULT 'buyer',
        "firstName" character varying NOT NULL,
        "lastName" character varying NOT NULL,
        "country" character varying NOT NULL,
        "language" "user_language_enum" NOT NULL DEFAULT 'fr',
        "avatarUrl" character varying,
        "isVerified" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "UQ_users_phone" UNIQUE ("phone")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "user_language_enum"`);
    await queryRunner.query(`DROP TYPE "user_role_enum"`);
  }
}
