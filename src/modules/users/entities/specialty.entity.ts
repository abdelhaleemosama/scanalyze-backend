import { Entity, PrimaryGeneratedColumn, Column, ManyToMany } from 'typeorm';
import { User } from './user.entity';

@Entity('specialty')
export class Specialty {
  @PrimaryGeneratedColumn('uuid')
  specialty_id!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  name!: string;

  @ManyToMany(() => User, (user) => user.specialties)
  users!: User[];
}
