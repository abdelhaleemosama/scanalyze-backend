export const seedRoles = [
  { role_name: 'admin' },
  { role_name: 'doctor' },
  { role_name: 'ai_engineer' },
];

export const seedPermissions = [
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

export const seedSpecialties = [
  { name: 'Radiology' },
  { name: 'Neurology' },
  { name: 'Cardiology' },
  { name: 'Oncology' },
  { name: 'General' },
];

export const seedStatuses = [
  { status_name: 'New Scan' },
  { status_name: 'AI Processing' },
  { status_name: 'Unassigned' },
  { status_name: 'Assigned' },
  { status_name: 'Collaboration Pending' },
  { status_name: 'Finalized' },
  { status_name: 'Archived' },
];

export const seedUsers = [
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

export const seedModelVersionData = [
  {
    version_number: 'v1.0.0',
    model_path: 's3://scanalyze-models/chest-ct-v1.0.0.pth',
    accuracy: 0.89,
    f1_score: 0.87,
    model_metrics: {
      precision: 0.88,
      recall: 0.86,
      auc: 0.92,
      training_samples: 10000,
      validation_samples: 2000,
    },
    is_active: true,
    deployment_date: new Date('2026-01-15'),
  },
  {
    version_number: 'v0.9.0',
    model_path: 's3://scanalyze-models/chest-ct-v0.9.0.pth',
    accuracy: 0.85,
    f1_score: 0.83,
    model_metrics: {
      precision: 0.84,
      recall: 0.82,
      auc: 0.89,
      training_samples: 8000,
      validation_samples: 1500,
    },
    is_active: false,
    deployment_date: new Date('2025-11-01'),
  },
];
