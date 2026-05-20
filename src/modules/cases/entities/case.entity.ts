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
import { Patient } from '../../patients/entities/patient.entity';
import { User } from '../../users/entities/user.entity';
import { Specialty } from '../../users/entities/specialty.entity';
import { Status } from './status.entity';
import { AssignmentTypeEnum } from '../../../common/enums/assignment-type.enum';

@Entity('case')
export class Case {
  @PrimaryGeneratedColumn('uuid')
  case_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  patient_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_doctor_id!: string | null;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  specialty_id!: string | null;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_status_id!: string;

  @Column({
    type: 'enum',
    enum: AssignmentTypeEnum,
    default: AssignmentTypeEnum.MANUAL,
  })
  assignment_type!: AssignmentTypeEnum;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;

  @Column({ type: 'timestamp', nullable: true })
  finalized_at!: Date | null;

  @ManyToOne(() => Patient)
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_doctor_id' })
  assignedDoctor!: User | null;

  @ManyToOne(() => Specialty)
  @JoinColumn({ name: 'specialty_id' })
  specialty!: Specialty | null;

  @ManyToOne(() => Status)
  @JoinColumn({ name: 'case_status_id' })
  caseStatus!: Status;

  // TODO: Extract and persist exam_title for frontend report template display.

}
