import { DataSource } from 'typeorm';
import { Status } from '../../modules/cases/entities/status.entity';
import { seedStatuses as seedStatusData } from '../seed/seed-data';

export const seedStatuses = async (dataSource: DataSource): Promise<Status[]> => {
  console.log('Seeding statuses...');
  
  const statusRepository = dataSource.getRepository(Status);

  const existing = await statusRepository.find({ select: ['status_name'] });
  const existingNames = new Set(existing.map((status) => status.status_name));
  const missingStatuses = seedStatusData.filter(
    (status) => !existingNames.has(status.status_name),
  );

  if (missingStatuses.length === 0) {
    console.log('Statuses already exist, skipping seed');
    return statusRepository.find();
  }

  const savedStatuses = await statusRepository.save(missingStatuses);
  console.log(`Created ${savedStatuses.length} statuses`);

  return statusRepository.find();
};
