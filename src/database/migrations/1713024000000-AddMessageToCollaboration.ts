import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddMessageToCollaboration1713024000000 implements MigrationInterface {
  name = 'AddMessageToCollaboration1713024000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add message column to collaboration table
    await queryRunner.addColumn(
      'collaboration',
      new TableColumn({
        name: 'message',
        type: 'text',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove message column from collaboration table
    await queryRunner.dropColumn('collaboration', 'message');
  }
}
