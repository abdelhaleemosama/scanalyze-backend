import { Entity, PrimaryGeneratedColumn, Column, ManyToMany } from 'typeorm';
import { Role } from './role.entity';

@Entity('permission')
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  permission_id!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  permission_name!: string;

  @ManyToMany(() => Role, (role) => role.permissions)
  roles!: Role[];
}
