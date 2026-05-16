import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../config/database.config';
import { seedRoles } from '../seeders/role.seeder';
import { seedPermissions, seedRolePermissions } from '../seeders/permission.seeder';
import { seedSpecialties } from '../seeders/specialty.seeder';
import { seedStatuses } from '../seeders/status.seeder';
import { seedUsers } from '../seeders/user.seeder';
import { seedModelVersions } from '../seeders/model-version.seeder';
import { seedMockData } from '../seeders/mock-data.seeder';

async function seed() {
  console.log('========================================');
  console.log('Starting database seed...');
  console.log('========================================\n');

  const dataSource = new DataSource(dataSourceOptions);
  await dataSource.initialize();

  console.log('Database connection established\n');

  try {
    // Seed roles
    const roles = await seedRoles(dataSource);

    // Seed permissions
    const permissions = await seedPermissions(dataSource);

    // Map role permissions
    await seedRolePermissions(dataSource, roles, permissions);

    // Seed specialties
    await seedSpecialties(dataSource);

    // Seed statuses
    await seedStatuses(dataSource);

    // Seed users
    await seedUsers(dataSource, roles);

    // Seed model versions
    await seedModelVersions(dataSource);

    // Seed comprehensive mock data (patients, cases, scans, diagnoses, reports)
    await seedMockData(dataSource);

    console.log('\n========================================');
    console.log('Seed completed successfully!');
    console.log('========================================');
  } catch (error) {
    console.error('\n========================================');
    console.error('Seed failed:', error);
    console.error('========================================');
    throw error;
  } finally {
    await dataSource.destroy();
  }
}

seed().catch((error) => {
  console.error('Fatal error during seed:', error);
  process.exit(1);
});
