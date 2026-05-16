import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Case } from '../../cases/entities/case.entity';
import { User } from '../../users/entities/user.entity';

@Entity('collaboration')
export class Collaboration {
  @PrimaryGeneratedColumn('uuid')
  collaboration_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  doctor_inviter_id!: string;

  @Column({ type: 'varchar', nullable: false })
  collaboration_link!: string;

  @Column({ type: 'timestamp', nullable: false })
  expiry_timestamp!: Date;

  /**
   * Stores collaborator comments as a JSON array:
   * [{ author: string, text: string, time: ISO string }]
   */
  @Column({ type: 'text', nullable: true })
  opinion!: string | null;

  @Column({ type: 'text', nullable: true })
  message!: string | null;

  /** Optional label set by the doctor — e.g. a team or department name */
  @Column({ type: 'varchar', nullable: false })
  collaborator_name!: string;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'doctor_inviter_id' })
  doctorInviter!: User;
}
