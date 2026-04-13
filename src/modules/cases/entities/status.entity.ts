import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('status')
export class Status {
  @PrimaryGeneratedColumn('uuid')
  status_id!: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  status_name!: string;
}
