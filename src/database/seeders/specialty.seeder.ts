import { DataSource } from 'typeorm';
import { Specialty } from '../../modules/users/entities/specialty.entity';

export const seedSpecialties = async (dataSource: DataSource): Promise<Specialty[]> => {
  console.log('Seeding specialties...');
  
  const specialtyRepository = dataSource.getRepository(Specialty);
  
  const specialties = [
    { name: 'Radiology' },
    { name: 'Neurology' },
    { name: 'Cardiology' },
    { name: 'Oncology' },
    { name: 'General' },
  ];

  const savedSpecialties = await specialtyRepository.save(specialties);
  console.log(`Created ${savedSpecialties.length} specialties`);
  
  return savedSpecialties;
};
