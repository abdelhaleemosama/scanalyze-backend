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
  { name: 'General Radiology' },
  { name: 'Neuroradiology' },
  { name: 'Cardiovascular Radiology' },
  { name: 'Musculoskeletal Radiology' },
  { name: 'Pediatric Radiology' },
  { name: 'Interventional Radiology' },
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
    specialties: [],
  },
  {
    username: 'dr_haleem',
    email: 'dr.haleem@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
    specialties: ['General Radiology', 'Pediatric Radiology'],
  },
  {
    username: 'ai_eng',
    email: 'ai.eng@scanalyze.com',
    password: 'AiEng@1234',
    role: 'ai_engineer',
    specialties: [],
  },
  {
    username: 'dr_sara',
    email: 'dr.sara@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
    specialties: ['Neuroradiology'],
  },
  {
    username: 'dr_mohamed',
    email: 'dr.mohamed@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
    specialties: ['Cardiovascular Radiology', 'Interventional Radiology'],
  },
  {
    username: 'dr_nour',
    email: 'dr.nour@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
    specialties: ['Musculoskeletal Radiology'],
  },
  {
    username: 'dr_omar',
    email: 'dr.omar@scanalyze.com',
    password: 'Doctor@1234',
    role: 'doctor',
    specialties: ['General Radiology'],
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

export const seedPatients = [
  {
    clinic_id: 'P-0000001',
    name: 'John Doe',
    date_of_birth: new Date('1980-05-15'),
    gender: 'M',
  },
  {
    clinic_id: 'P-0000002',
    name: 'Jane Smith',
    date_of_birth: new Date('1992-10-22'),
    gender: 'F',
  },
  {
    clinic_id: 'P-0000003',
    name: 'Michael Johnson',
    date_of_birth: new Date('1975-03-08'),
    gender: 'M',
  },
  {
    clinic_id: 'P-0000004',
    name: 'Emily Davis',
    date_of_birth: new Date('1988-11-30'),
    gender: 'F',
  },
];

export const seedCases = [
  {
    clinic_id: 'P-0000001',
    assigned_doctor_username: 'dr_haleem',
    status_name: 'Assigned',
  },
  {
    clinic_id: 'P-0000002',
    assigned_doctor_username: 'dr_sara',
    status_name: 'Collaboration Pending',
  },
  {
    clinic_id: 'P-0000003',
    assigned_doctor_username: 'dr_mohamed',
    status_name: 'Finalized',
  },
  {
    clinic_id: 'P-0000004',
    assigned_doctor_username: null,
    status_name: 'Unassigned',
  },
];

export const seedScans = [
  {
    file_path: 'patient_1', // Used as the key for google drive anonymized folder
    storage_location: 'gdrive',
  },
  {
    file_path: 'patient_2',
    storage_location: 'gdrive',
  },
  {
    file_path: 'patient_3',
    storage_location: 'gdrive',
  },
  {
    file_path: 'patient_4',
    storage_location: 'gdrive',
  },
];
