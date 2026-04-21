import { DataSource } from 'typeorm';
import { Permission } from '../../modules/users/entities/permission.entity';
import { Role } from '../../modules/users/entities/role.entity';
import { rolePermissionMap, seedPermissions as seedPermissionData } from '../seed/seed-data';

export const seedPermissions = async (dataSource: DataSource): Promise<Permission[]> => {
  console.log('Seeding permissions...');
  
  const permissionRepository = dataSource.getRepository(Permission);

  const existing = await permissionRepository.find({ select: ['permission_name'] });
  const existingNames = new Set(existing.map((permission) => permission.permission_name));
  const missingPermissions = seedPermissionData.filter(
    (name) => !existingNames.has(name),
  );

  if (missingPermissions.length === 0) {
    console.log('Permissions already exist, skipping seed');
    return permissionRepository.find();
  }

  const permissionEntities = missingPermissions.map((name) => ({ permission_name: name }));
  const savedPermissions = await permissionRepository.save(permissionEntities);

  console.log(`Created ${savedPermissions.length} permissions`);

  return permissionRepository.find();
};

export const seedRolePermissions = async (
  dataSource: DataSource,
  roles: Role[],
  permissions: Permission[],
): Promise<void> => {
  console.log('Mapping role permissions...');
  
  const existingPairs = await dataSource
    .createQueryBuilder()
    .select(['rp.role_id AS role_id', 'rp.permission_id AS permission_id'])
    .from('role_permission', 'rp')
    .getRawMany();
  const existingPairSet = new Set(
    existingPairs.map(
      (pair: { role_id: string; permission_id: string }) =>
        `${pair.role_id}:${pair.permission_id}`,
    ),
  );
  const pendingPairs: Array<{ role_id: string; permission_id: string }> = [];
  
  for (const role of roles) {
    const rolePerms = rolePermissionMap[role.role_name];
    
    if (rolePerms === 'all') {
      for (const perm of permissions) {
        const key = `${role.role_id}:${perm.permission_id}`;
        if (!existingPairSet.has(key)) {
          pendingPairs.push({
            role_id: role.role_id,
            permission_id: perm.permission_id,
          });
          existingPairSet.add(key);
        }
      }
    } else if (Array.isArray(rolePerms)) {
      for (const permName of rolePerms) {
        const perm = permissions.find((p) => p.permission_name === permName);
        if (perm) {
          const key = `${role.role_id}:${perm.permission_id}`;
          if (!existingPairSet.has(key)) {
            pendingPairs.push({
              role_id: role.role_id,
              permission_id: perm.permission_id,
            });
            existingPairSet.add(key);
          }
        }
      }
    }
  }

  if (pendingPairs.length > 0) {
    await dataSource
      .createQueryBuilder()
      .insert()
      .into('role_permission')
      .values(pendingPairs)
      .execute();
  }
  
  console.log('Role permissions mapped');
};
