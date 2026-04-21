import { DataSource } from 'typeorm';
import { Role } from '../../modules/users/entities/role.entity';
import { seedRoles as seedRoleData } from '../seed/seed-data';

export const seedRoles = async (dataSource: DataSource): Promise<Role[]> => {
  console.log('Seeding roles...');
  
  const roleRepository = dataSource.getRepository(Role);

  const existing = await roleRepository.find({ select: ['role_name'] });
  const existingNames = new Set(existing.map((role) => role.role_name));
  const missingRoles = seedRoleData.filter((role) => !existingNames.has(role.role_name));

  if (missingRoles.length === 0) {
    console.log('Roles already exist, skipping seed');
    return roleRepository.find();
  }

  const savedRoles = await roleRepository.save(missingRoles);
  console.log(`Created ${savedRoles.length} roles`);

  return roleRepository.find();
};
