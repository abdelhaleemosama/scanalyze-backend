import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../../modules/users/entities/user.entity';
import { Role } from '../../modules/users/entities/role.entity';

export const defaultUsers = [
  {
    username: 'admin',
    email: 'admin@scanalyze.com',
    password: 'Admin@1234',
    role: 'admin',
  },
  {
    username: 'dr_smith',
    email: 'dr.smith@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
  },
  {
    username: 'ai_eng',
    email: 'ai.eng@scanalyze.com',
    password: 'AiEng@1234',
    role: 'ai_engineer',
  },
];

export const seedUsers = async (dataSource: DataSource, roles: Role[]): Promise<User[]> => {
  console.log('Seeding users...');
  
  const userRepository = dataSource.getRepository(User);
  const savedUsers: User[] = [];

  for (const userData of defaultUsers) {
    const role = roles.find((r) => r.role_name === userData.role);
    
    if (!role) {
      console.error(`Role ${userData.role} not found for user ${userData.username}`);
      continue;
    }

    const hashedPassword = await bcrypt.hash(userData.password, 12);
    
    const user = await userRepository.save({
      username: userData.username,
      email: userData.email,
      password_hash: hashedPassword,
      role_id: role.role_id,
      is_active: true,
    });
    
    savedUsers.push(user);
    console.log(`Created user: ${userData.username}`);
  }

  return savedUsers;
};
