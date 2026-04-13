import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('patient')
export class Patient {
  @PrimaryGeneratedColumn('uuid')
  patient_id!: string;

  @Column({ type: 'varchar', nullable: false })
  clinic_id!: string;

  @Column({ type: 'date', nullable: false })
  date_of_birth!: Date;

  @Column({ type: 'varchar', nullable: false })
  gender!: string;

  @Column({ type: 'varchar', nullable: false })
  name!: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;
}
