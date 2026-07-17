import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMessages1753000000000 implements MigrationInterface {
  name = 'CreateMessages1753000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "senderId" uuid NOT NULL,
        "receiverId" uuid NOT NULL,
        "businessId" uuid NOT NULL,
        "content" text NOT NULL,
        "isRead" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_messages_sender" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_messages_receiver" FOREIGN KEY ("receiverId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_messages_business" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_messages_receiver_read" ON "messages" ("receiverId", "isRead")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_messages_sender" ON "messages" ("senderId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_messages_business" ON "messages" ("businessId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "messages"`);
  }
}
