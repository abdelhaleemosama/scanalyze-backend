import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDiagnosisVisualizationSource1776686759356 implements MigrationInterface {
    name = 'AddDiagnosisVisualizationSource1776686759356'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" ADD "visualization_source_artifact_path" character varying`);
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" ADD "visualization_source_metadata" jsonb`);
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" ADD "visualization_source_created_at" TIMESTAMP`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" DROP COLUMN "visualization_source_created_at"`);
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" DROP COLUMN "visualization_source_metadata"`);
        await queryRunner.query(`ALTER TABLE "ai_diagnosis" DROP COLUMN "visualization_source_artifact_path"`);
    }
}
