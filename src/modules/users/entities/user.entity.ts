import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  ManyToMany,
  JoinTable,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Role } from './role.entity';
import { Specialty } from './specialty.entity';

@Entity('user')
export class User {
  @PrimaryGeneratedColumn('uuid')
  user_id!: string;

  @Column({ type: 'uuid', nullable: false })
  @Index()
  role_id!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  username!: string;

  @Column({ type: 'varchar', nullable: false })
  password_hash!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  email!: string;

  @Column({ type: 'boolean', default: true })
  is_active!: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;

  @Column({ type: 'timestamp', nullable: true })
  deleted_at!: Date | null;

  @ManyToOne(() => Role, (role) => role.users)
  @JoinColumn({ name: 'role_id' })
  role!: Role;

  @ManyToMany(() => Specialty, (specialty) => specialty.users)
  @JoinTable({
    name: 'user_specialty',
    joinColumn: { name: 'user_id', referencedColumnName: 'user_id' },
    inverseJoinColumn: { name: 'specialty_id', referencedColumnName: 'specialty_id' },
  })
  specialties!: Specialty[];
}
