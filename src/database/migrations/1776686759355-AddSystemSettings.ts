import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSystemSettings1776686759355 implements MigrationInterface {
  name = 'AddSystemSettings1776686759355';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "system_setting" (
        "key" character varying NOT NULL,
        "value" character varying NOT NULL,
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_system_setting_key" PRIMARY KEY ("key")
      )
    `);

    await queryRunner.query(`
      INSERT INTO "system_setting" ("key", "value")
      VALUES ('visualization_type', 'heatmap')
      ON CONFLICT ("key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "system_setting"`);
  }
}
