import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('model_version')
export class ModelVersion {
  @PrimaryGeneratedColumn('uuid')
  model_version_id!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  version_number!: string;

  @Column({ type: 'varchar', nullable: false })
  model_path!: string;

  @Column({ type: 'float', nullable: true })
  accuracy!: number | null;

  @Column({ type: 'float', nullable: true })
  f1_score!: number | null;

  @Column({ type: 'jsonb', nullable: true })
  model_metrics!: Record<string, unknown> | null;

  @Column({ type: 'boolean', default: false })
  is_active!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  deployment_date!: Date | null;
}
