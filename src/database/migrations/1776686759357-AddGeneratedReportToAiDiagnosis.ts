import { MigrationInterface, QueryRunner } from "typeorm";

export class AddGeneratedReportToAiDiagnosis1776686759357 implements MigrationInterface {
    name = 'AddGeneratedReportToAiDiagnosis1776686759357'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" ADD "generated_report" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" DROP COLUMN "generated_report"`);
    }
}
