import { DataSource } from 'typeorm';
import { Case } from '../../modules/cases/entities/case.entity';
import { Patient } from '../../modules/patients/entities/patient.entity';
import { User } from '../../modules/users/entities/user.entity';
import { Status } from '../../modules/cases/entities/status.entity';
import { seedCases } from '../seed/seed-data';

export const seedCaseData = async (dataSource: DataSource) => {
  const caseRepo = dataSource.getRepository(Case);
  const patientRepo = dataSource.getRepository(Patient);
  const userRepo = dataSource.getRepository(User);
  const statusRepo = dataSource.getRepository(Status);

  for (const c of seedCases) {
    const patient = await patientRepo.findOne({ where: { clinic_id: c.clinic_id } });
    const doctor = await userRepo.findOne({ where: { username: c.assigned_doctor_username } });
    const status = await statusRepo.findOne({ where: { status_name: c.status_name } });

    if (patient && status) {
      // Check if case already exists for this patient simply
      const existing = await caseRepo.findOne({ where: { patient_id: patient.patient_id } });
      if (!existing) {
        const newCase = caseRepo.create({
          patient_id: patient.patient_id,
          assigned_doctor_id: doctor ? doctor.user_id : null,
          case_status_id: status.status_id,
        });
        await caseRepo.save(newCase);
      }
    }
  }
  console.log('Seeded cases');
};
