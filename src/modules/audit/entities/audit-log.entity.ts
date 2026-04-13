import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('audit_log')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  audit_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  user_id!: string | null;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  record_id!: string;

  @Column({ type: 'varchar', nullable: false })
  @Index()
  table_name!: string;

  @Column({ type: 'varchar', nullable: false })
  action!: string;

  @Column({ type: 'jsonb', nullable: true })
  old_values!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  new_values!: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  timestamp!: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user!: User | null;
}
