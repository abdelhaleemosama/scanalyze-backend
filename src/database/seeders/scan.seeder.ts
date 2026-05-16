import { DataSource } from 'typeorm';
import { Scan } from '../../modules/scans/entities/scan.entity';
import { Case } from '../../modules/cases/entities/case.entity';
import { seedScans } from '../seed/seed-data';

export const seedScanData = async (dataSource: DataSource) => {
  const scanRepo = dataSource.getRepository(Scan);
  const caseRepo = dataSource.getRepository(Case);

  const cases = await caseRepo.find();
  
  if (cases.length > 0) {
    for (let i = 0; i < seedScans.length; i++) {
      const c = cases[i % cases.length]; // Round robin
      const s = seedScans[i];
      const existing = await scanRepo.findOne({ where: { file_path: s.file_path, case_id: c.case_id } });
      if (!existing) {
        const scan = scanRepo.create({
          case_id: c.case_id,
          file_path: s.file_path,
          storage_location: s.storage_location,
        });
        await scanRepo.save(scan);
      }
    }
    console.log('Seeded scans');
  }
};
