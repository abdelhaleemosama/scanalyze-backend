import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../../modules/users/entities/user.entity';
import { Role } from '../../modules/users/entities/role.entity';
import { Specialty } from '../../modules/users/entities/specialty.entity';
import { seedUsers as seedUserData } from '../seed/seed-data';
import { In } from 'typeorm';

export const seedUsers = async (dataSource: DataSource, roles: Role[]): Promise<User[]> => {
  console.log('Seeding users...');
  
  const userRepository = dataSource.getRepository(User);
  const savedUsers: User[] = [];

  for (const userData of seedUserData) {
    const role = roles.find((r) => r.role_name === userData.role);
    
    if (!role) {
      console.error(`Role ${userData.role} not found for user ${userData.username}`);
      continue;
    }

    const existingUser = await userRepository.findOne({
      where: [{ email: userData.email }, { username: userData.username }],
      relations: ['specialties'],
    });

    // Fetch specialties for the user if they exist
    let userSpecialties: Specialty[] = [];
    if (userData.specialties && userData.specialties.length > 0) {
      const specialtyRepository = dataSource.getRepository(Specialty);
      userSpecialties = await specialtyRepository.find({
        where: { name: In(userData.specialties) },
      });
    }

    if (existingUser) {
      console.log(`User already exists: ${userData.username}`);
      
      // Update specialties if they've changed
      if (userSpecialties.length > 0) {
        existingUser.specialties = userSpecialties;
        await userRepository.save(existingUser);
        console.log(`Updated specialties for user: ${userData.username}`);
      }
      
      savedUsers.push(existingUser);
      continue;
    }

    const hashedPassword = await bcrypt.hash(userData.password, 12);
    
    const user = await userRepository.save({
      username: userData.username,
      email: userData.email,
      password_hash: hashedPassword,
      role_id: role.role_id,
      is_active: true,
      specialties: userSpecialties,
    });
    
    savedUsers.push(user);
    console.log(`Created user: ${userData.username}`);
  }

  return savedUsers;
};
