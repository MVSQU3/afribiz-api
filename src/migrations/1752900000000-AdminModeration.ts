import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminModeration1752900000000 implements MigrationInterface {
  name = 'AdminModeration1752900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Motif de rejet visible par le vendeur
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD COLUMN "moderationNote" text`,
    );
    // Suspension de compte
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "isSuspended" boolean NOT NULL DEFAULT false`,
    );
    // Signalements
    await queryRunner.query(
      `CREATE TYPE "report_status_enum" AS ENUM ('open', 'resolved', 'dismissed')`,
    );
    await queryRunner.query(`
      CREATE TABLE "reports" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "reporterId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "reason" text NOT NULL,
        "status" "report_status_enum" NOT NULL DEFAULT 'open',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_reports_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reports_reporter" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_reports_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_reports_status" ON "reports" ("status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "reports"`);
    await queryRunner.query(`DROP TYPE "report_status_enum"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "isSuspended"`);
    await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "moderationNote"`);
  }
}
