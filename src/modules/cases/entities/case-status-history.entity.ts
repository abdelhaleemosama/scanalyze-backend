import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { Case } from './case.entity';
import { Status } from './status.entity';

@Entity('case_status_history')
export class CaseStatusHistory {
  @PrimaryGeneratedColumn('uuid')
  history_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  status_id!: string;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  changed_at!: Date;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;

  @ManyToOne(() => Status)
  @JoinColumn({ name: 'status_id' })
  status!: Status;
}
