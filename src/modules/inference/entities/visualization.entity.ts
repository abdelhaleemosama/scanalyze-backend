import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { AiDiagnosis } from './ai-diagnosis.entity';
import { VisualizationTypeEnum } from '../../../common/enums/visualization-type.enum';

@Entity('visualization')
export class Visualization {
  @PrimaryGeneratedColumn('uuid')
  visualization_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  diagnosis_id!: string;

  @Column({
    type: 'enum',
    enum: VisualizationTypeEnum,
    nullable: false,
  })
  type!: VisualizationTypeEnum;

  @Column({ type: 'jsonb', nullable: true })
  coordinates_json!: Record<string, unknown> | null;

  @Column({ type: 'varchar', nullable: false })
  file_path!: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @ManyToOne(() => AiDiagnosis)
  @JoinColumn({ name: 'diagnosis_id' })
  diagnosis!: AiDiagnosis;
}
