import { DataSource } from 'typeorm';
import { Specialty } from '../../modules/users/entities/specialty.entity';
import { seedSpecialties as seedSpecialtyData } from '../seed/seed-data';

export const seedSpecialties = async (dataSource: DataSource): Promise<Specialty[]> => {
  console.log('Seeding specialties...');
  
  const specialtyRepository = dataSource.getRepository(Specialty);

  const existing = await specialtyRepository.find({ select: ['name'] });
  const existingNames = new Set(existing.map((specialty) => specialty.name));
  const missingSpecialties = seedSpecialtyData.filter(
    (specialty) => !existingNames.has(specialty.name),
  );

  if (missingSpecialties.length === 0) {
    console.log('Specialties already exist, skipping seed');
    return specialtyRepository.find();
  }

  const savedSpecialties = await specialtyRepository.save(missingSpecialties);
  console.log(`Created ${savedSpecialties.length} specialties`);

  return specialtyRepository.find();
};
