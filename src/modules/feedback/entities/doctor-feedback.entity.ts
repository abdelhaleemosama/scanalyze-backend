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
import { User } from '../../users/entities/user.entity';

@Entity('doctor_feedback')
export class DoctorFeedback {
  @PrimaryGeneratedColumn('uuid')
  feedback_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  doctor_id!: string;

  @Column({ type: 'varchar', nullable: false })
  feedback_type!: string;

  @Column({ type: 'varchar', nullable: true })
  correct_diagnosis!: string | null;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  submitted_at!: Date;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'doctor_id' })
  doctor!: User;
}
