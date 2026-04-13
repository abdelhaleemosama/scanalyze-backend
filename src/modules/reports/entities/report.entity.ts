import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Case } from '../../cases/entities/case.entity';

@Entity('report')
export class Report {
  @PrimaryGeneratedColumn('uuid')
  report_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'text', nullable: false })
  content!: string;

  @Column({ type: 'boolean', default: false })
  is_final!: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;
}
