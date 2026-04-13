import { DataSource } from 'typeorm';
import { Role } from '../../modules/users/entities/role.entity';

export const seedRoles = async (dataSource: DataSource): Promise<Role[]> => {
  console.log('Seeding roles...');
  
  const roleRepository = dataSource.getRepository(Role);
  
  const roles = [
    { role_name: 'admin' },
    { role_name: 'doctor' },
    { role_name: 'ai_engineer' },
  ];

  const savedRoles = await roleRepository.save(roles);
  console.log(`Created ${savedRoles.length} roles`);
  
  return savedRoles;
};
