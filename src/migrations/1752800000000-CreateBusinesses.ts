import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBusinesses1752800000000 implements MigrationInterface {
  name = 'CreateBusinesses1752800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "business_sector_enum" AS ENUM ('commerce', 'tech', 'agriculture', 'restauration', 'services', 'industrie')`,
    );
    await queryRunner.query(
      `CREATE TYPE "business_type_enum" AS ENUM ('digital', 'physical', 'hybrid')`,
    );
    await queryRunner.query(
      `CREATE TYPE "business_status_enum" AS ENUM ('draft', 'pending', 'published', 'sold', 'archived')`,
    );
    await queryRunner.query(`
      CREATE TABLE "businesses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "sellerId" uuid NOT NULL,
        "title" character varying NOT NULL,
        "description" text NOT NULL,
        "country" character varying NOT NULL,
        "city" character varying NOT NULL,
        "sector" "business_sector_enum" NOT NULL,
        "businessType" "business_type_enum" NOT NULL,
        "foundedYear" integer NOT NULL,
        "employees" integer NOT NULL,
        "annualRevenue" numeric(15,2) NOT NULL,
        "netProfit" numeric(15,2) NOT NULL,
        "askingPrice" numeric(15,2) NOT NULL,
        "reasonForSale" text NOT NULL,
        "status" "business_status_enum" NOT NULL DEFAULT 'draft',
        "isPremium" boolean NOT NULL DEFAULT false,
        "viewsCount" integer NOT NULL DEFAULT 0,
        "publishedAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_businesses_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_businesses_seller" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_search" ON "businesses" ("country", "sector", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_businesses_seller" ON "businesses" ("sellerId")`,
    );
    await queryRunner.query(`
      CREATE TABLE "business_images" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "businessId" uuid NOT NULL,
        "url" character varying NOT NULL,
        "position" integer NOT NULL DEFAULT 0,
        "isPrimary" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_business_images_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_business_images_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_business_images_business" ON "business_images" ("businessId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "business_images"`);
    await queryRunner.query(`DROP TABLE "businesses"`);
    await queryRunner.query(`DROP TYPE "business_status_enum"`);
    await queryRunner.query(`DROP TYPE "business_type_enum"`);
    await queryRunner.query(`DROP TYPE "business_sector_enum"`);
  }
}
