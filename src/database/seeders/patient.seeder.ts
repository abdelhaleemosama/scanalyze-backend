import { DataSource } from 'typeorm';
import { Patient } from '../../modules/patients/entities/patient.entity';
import { seedPatients } from '../seed/seed-data';

export const seedPatientData = async (dataSource: DataSource) => {
  const patientRepository = dataSource.getRepository(Patient);
  
  for (const p of seedPatients) {
    const existing = await patientRepository.findOne({ where: { clinic_id: p.clinic_id } });
    if (!existing) {
      const patient = patientRepository.create(p);
      await patientRepository.save(patient);
    }
  }
  console.log('Seeded patients');
};
