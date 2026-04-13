import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Case } from '../../cases/entities/case.entity';
import { ModelVersion } from './model-version.entity';
import { InferenceStatusEnum } from '../../../common/enums/inference-status.enum';

@Entity('ai_diagnosis')
export class AiDiagnosis {
  @PrimaryGeneratedColumn('uuid')
  diagnosis_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  model_version_id!: string;

  @Column({
    type: 'enum',
    enum: InferenceStatusEnum,
    default: InferenceStatusEnum.QUEUED,
  })
  status!: InferenceStatusEnum;

  @Column({ type: 'float', nullable: true })
  confidence_score!: number | null;

  @Column({ type: 'text', nullable: true })
  findings!: string | null;

  @Column({ type: 'varchar', nullable: true })
  diagnosis_text!: string | null;

  @Column({ type: 'boolean', default: true })
  is_primary!: boolean;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  inference_timestamp!: Date;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;

  @ManyToOne(() => ModelVersion)
  @JoinColumn({ name: 'model_version_id' })
  modelVersion!: ModelVersion;
}
