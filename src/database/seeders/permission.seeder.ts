import { DataSource } from 'typeorm';
import { Permission } from '../../modules/users/entities/permission.entity';
import { Role } from '../../modules/users/entities/role.entity';

export const permissions = [
  'user:create',
  'user:read',
  'user:update',
  'user:delete',
  'user:assign_role',
  'patient:create',
  'patient:read',
  'patient:update',
  'patient:delete',
  'case:create',
  'case:read',
  'case:update',
  'case:delete',
  'case:assign_doctor',
  'scan:read',
  'scan:register',
  'scan:delete',
  'inference:start',
  'inference:read',
  'inference:callback',
  'report:create',
  'report:read',
  'report:update',
  'report:finalize',
  'feedback:create',
  'feedback:read',
  'collaboration:create',
  'collaboration:read',
  'collaboration:update',
  'audit:read',
  'audit:export',
  'admin:status_config',
  'admin:assignment_rules',
  'model:read',
  'model:deploy',
  'model:retire',
];

export const rolePermissionMap: Record<string, string[] | string> = {
  admin: 'all',
  doctor: [
    'patient:read',
    'case:read',
    'case:update',
    'scan:read',
    'scan:register',
    'inference:read',
    'report:create',
    'report:read',
    'report:update',
    'feedback:create',
    'feedback:read',
    'collaboration:create',
    'collaboration:read',
    'collaboration:update',
  ],
  ai_engineer: [
    'case:read',
    'scan:read',
    'inference:start',
    'inference:read',
    'inference:callback',
    'report:read',
    'feedback:read',
    'audit:read',
    'model:read',
    'model:deploy',
    'model:retire',
  ],
};

export const seedPermissions = async (dataSource: DataSource): Promise<Permission[]> => {
  console.log('Seeding permissions...');
  
  const permissionRepository = dataSource.getRepository(Permission);
  
  const permissionEntities = permissions.map((name) => ({ permission_name: name }));
  const savedPermissions = await permissionRepository.save(permissionEntities);
  
  console.log(`Created ${savedPermissions.length} permissions`);
  
  return savedPermissions;
};

export const seedRolePermissions = async (
  dataSource: DataSource,
  roles: Role[],
  permissions: Permission[],
): Promise<void> => {
  console.log('Mapping role permissions...');
  
  const rolePermissionRepo = dataSource.getRepository('role_permission');
  
  for (const role of roles) {
    const rolePerms = rolePermissionMap[role.role_name];
    
    if (rolePerms === 'all') {
      for (const perm of permissions) {
        await rolePermissionRepo.save({
          role_id: role.role_id,
          permission_id: perm.permission_id,
        });
      }
    } else if (Array.isArray(rolePerms)) {
      for (const permName of rolePerms) {
        const perm = permissions.find((p) => p.permission_name === permName);
        if (perm) {
          await rolePermissionRepo.save({
            role_id: role.role_id,
            permission_id: perm.permission_id,
          });
        }
      }
    }
  }
  
  console.log('Role permissions mapped');
};
