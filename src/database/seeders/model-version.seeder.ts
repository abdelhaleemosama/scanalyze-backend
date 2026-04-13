import { DataSource } from 'typeorm';
import { ModelVersion } from '../../modules/inference/entities/model-version.entity';

export const seedModelVersions = async (dataSource: DataSource): Promise<ModelVersion[]> => {
  console.log('Seeding model versions...');
  
  const modelVersionRepository = dataSource.getRepository(ModelVersion);
  
  // Check if any models already exist
  const existingCount = await modelVersionRepository.count();
  if (existingCount > 0) {
    console.log('Model versions already exist, skipping seed');
    return [];
  }
  
  const modelVersions = [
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

  const savedModels = await modelVersionRepository.save(modelVersions);
  console.log(`Created ${savedModels.length} model versions`);
  
  return savedModels;
};
