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

@Entity('scan')
export class Scan {
  @PrimaryGeneratedColumn('uuid')
  scan_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  case_id!: string;

  @Column({ type: 'varchar', nullable: false })
  file_path!: string;

  @Column({ type: 'varchar', nullable: false })
  storage_location!: string;

  @Column({ type: 'boolean', default: false })
  is_encrypted!: boolean;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  ingestion_date!: Date;

  @ManyToOne(() => Case)
  @JoinColumn({ name: 'case_id' })
  case!: Case;
}
