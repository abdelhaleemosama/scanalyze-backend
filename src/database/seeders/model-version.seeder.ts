import { DataSource } from 'typeorm';
import { ModelVersion } from '../../modules/inference/entities/model-version.entity';
import { seedModelVersionData } from '../seed/seed-data';

export const seedModelVersions = async (dataSource: DataSource): Promise<ModelVersion[]> => {
  console.log('Seeding model versions...');
  
  const modelVersionRepository = dataSource.getRepository(ModelVersion);

  const existing = await modelVersionRepository.find({ select: ['version_number'] });
  const existingVersions = new Set(
    existing.map((modelVersion) => modelVersion.version_number),
  );
  const missingVersions = seedModelVersionData.filter(
    (modelVersion) => !existingVersions.has(modelVersion.version_number),
  );

  if (missingVersions.length === 0) {
    console.log('Model versions already exist, skipping seed');
    return modelVersionRepository.find();
  }

  const savedModels = await modelVersionRepository.save(missingVersions);
  console.log(`Created ${savedModels.length} model versions`);

  return modelVersionRepository.find();
};
