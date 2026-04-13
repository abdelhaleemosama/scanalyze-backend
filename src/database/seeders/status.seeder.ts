import { DataSource } from 'typeorm';
import { Status } from '../../modules/cases/entities/status.entity';

export const seedStatuses = async (dataSource: DataSource): Promise<Status[]> => {
  console.log('Seeding statuses...');
  
  const statusRepository = dataSource.getRepository(Status);
  
  const statuses = [
    { status_name: 'New Scan' },
    { status_name: 'AI Processing' },
    { status_name: 'Unassigned' },
    { status_name: 'Assigned' },
    { status_name: 'Collaboration Pending' },
    { status_name: 'Finalized' },
    { status_name: 'Archived' },
  ];

  const savedStatuses = await statusRepository.save(statuses);
  console.log(`Created ${savedStatuses.length} statuses`);
  
  return savedStatuses;
};
