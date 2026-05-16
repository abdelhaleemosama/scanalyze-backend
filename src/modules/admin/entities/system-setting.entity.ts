import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_setting')
export class SystemSetting {
  @PrimaryColumn({ type: 'varchar' })
  key!: string;

  @Column({ type: 'varchar', nullable: false })
  value!: string;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at!: Date;
}
