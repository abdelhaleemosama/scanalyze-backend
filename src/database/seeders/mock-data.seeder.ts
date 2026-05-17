import { DataSource } from 'typeorm';
import { Patient } from '../../modules/patients/entities/patient.entity';
import { Case } from '../../modules/cases/entities/case.entity';
import { Scan } from '../../modules/scans/entities/scan.entity';
import { AiDiagnosis } from '../../modules/inference/entities/ai-diagnosis.entity';
import { Visualization } from '../../modules/inference/entities/visualization.entity';
import { Report } from '../../modules/reports/entities/report.entity';
import { Status } from '../../modules/cases/entities/status.entity';
import { User } from '../../modules/users/entities/user.entity';
import { ModelVersion } from '../../modules/inference/entities/model-version.entity';
import { InferenceStatusEnum } from '../../common/enums/inference-status.enum';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

const DEFAULT_LOCAL_VISUALIZATION_MANIFEST_URL =
  'http://127.0.0.1:8090/patient_1-20260517-190321/visualization_manifest.json';

const activeDiagnosisTemplates = [
  {
    diagnosis_text: 'Likely Malignant',
    findings: 'Suspicious mass detected in upper lobe.',
    confidenceOffset: 0,
  },
  {
    diagnosis_text: 'Inflammatory Nodule',
    findings: 'Irregular pulmonary nodule with surrounding inflammatory change.',
    confidenceOffset: -7,
  },
  {
    diagnosis_text: 'Post-infectious Fibrosis',
    findings: 'Linear fibrotic bands and mild architectural distortion.',
    confidenceOffset: -12,
  },
];

const finalizedDiagnosisTemplates = [
  {
    diagnosis_text: 'Benign',
    findings: 'No active disease found. Small benign nodule.',
    confidenceOffset: 0,
  },
  {
    diagnosis_text: 'Stable Granuloma',
    findings: 'Stable calcified granuloma without aggressive features.',
    confidenceOffset: -5,
  },
];

export const seedMockData = async (dataSource: DataSource) => {
  console.log('Seeding Mock Data (15 Patients, 40+ Cases, Scans, AI Diagnoses, Reports)...');

  const patientRepo = dataSource.getRepository(Patient);
  const caseRepo = dataSource.getRepository(Case);
  const scanRepo = dataSource.getRepository(Scan);
  const aiDiagnosisRepo = dataSource.getRepository(AiDiagnosis);
  const visualizationRepo = dataSource.getRepository(Visualization);
  const reportRepo = dataSource.getRepository(Report);
  const statusRepo = dataSource.getRepository(Status);
  const userRepo = dataSource.getRepository(User);
  const modelVersionRepo = dataSource.getRepository(ModelVersion);

  // Clear existing mock data
  await dataSource.query('DELETE FROM collaboration');
  await dataSource.query('DELETE FROM case_status_history');
  await dataSource.query('DELETE FROM doctor_feedback');
  await dataSource.query('DELETE FROM report');
  await dataSource.query('DELETE FROM visualization');
  await dataSource.query('DELETE FROM ai_diagnosis');
  await dataSource.query('DELETE FROM scan');
  await dataSource.query('DELETE FROM "case"');
  await dataSource.query('DELETE FROM patient');

  const doctors = await userRepo.find({ where: { role: { role_name: 'doctor' } } });
  const statuses = await statusRepo.find();
  const modelVersions = await modelVersionRepo.find();
  const activeModel = modelVersions.find((m) => m.is_active) || modelVersions[0];
  const visualizationManifestUrl =
    process.env.SEED_VISUALIZATION_MANIFEST_URL || DEFAULT_LOCAL_VISUALIZATION_MANIFEST_URL;

  const getStatus = (name: string) => statuses.find((s) => s.status_name === name);

  const assignedStatus = getStatus('Assigned');
  const unassignedStatus = getStatus('Unassigned');
  const finalizedStatus = getStatus('Finalized');

  const seedDiagnosisWithVisualization = async (
    caseId: string,
    confidenceScore: number,
    diagnosisText: string,
    findings: string,
  ) => {
    if (!activeModel) return;

    const diagnosis = await aiDiagnosisRepo.save(
      aiDiagnosisRepo.create({
        case_id: caseId,
        model_version_id: activeModel.model_version_id,
        confidence_score: confidenceScore,
        findings,
        diagnosis_text: diagnosisText,
        status: InferenceStatusEnum.COMPLETED,
      }),
    );

    await visualizationRepo.save(
      visualizationRepo.create({
        diagnosis_id: diagnosis.diagnosis_id,
        type: VisualizationTypeEnum.HEATMAP,
        file_path: visualizationManifestUrl,
        coordinates_json: null,
      }),
    );
  };

  // Create 15 patients
  for (let i = 1; i <= 15; i++) {
    const newPatient = patientRepo.create({
      clinic_id: `P-${String(i).padStart(7, '0')}`,
      name: `Patient Name ${i}`,
      date_of_birth: new Date(1950 + i, (i % 12), (i % 28) + 1),
      gender: i % 2 === 0 ? 'F' : 'M',
    });
    const patient = await patientRepo.save(newPatient);

    // Create 1 active case
    const isAssigned = i % 2 === 0;
    const activeCaseStatus = isAssigned ? assignedStatus : unassignedStatus;
    const activeCaseDoctor = isAssigned ? doctors[i % doctors.length] : null;

    const activeCase = await caseRepo.save(
      caseRepo.create({
        patient_id: patient.patient_id,
        assigned_doctor_id: activeCaseDoctor ? activeCaseDoctor.user_id : null,
        case_status_id: activeCaseStatus!.status_id,
      })
    );

    // Create Scan for active case
    const mockScanFiles = ['patient_1', 'patient_2', 'patient_3', 'patient_4'];
    await scanRepo.save(
      scanRepo.create({
        case_id: activeCase.case_id,
        file_path: mockScanFiles[i % mockScanFiles.length],
        storage_location: 'gdrive',
      })
    );

    // Create AI Diagnoses for active case
    if (activeModel) {
      const diagnosisCount = i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1;
      for (const template of activeDiagnosisTemplates.slice(0, diagnosisCount)) {
        await seedDiagnosisWithVisualization(
          activeCase.case_id,
          85 + (i % 15) + template.confidenceOffset,
          template.diagnosis_text,
          template.findings,
        );
      }
    }

    // Create 3 finalized cases for case history
    for (let j = 1; j <= 3; j++) {
      const finalizedCase = await caseRepo.save(
        caseRepo.create({
          patient_id: patient.patient_id,
          assigned_doctor_id: doctors[(i + j) % doctors.length].user_id,
          case_status_id: finalizedStatus!.status_id,
          finalized_at: new Date(Date.now() - j * 86400000 * 30), // Past months
        })
      );

      await scanRepo.save(
        scanRepo.create({
          case_id: finalizedCase.case_id,
          file_path: mockScanFiles[(i + j) % mockScanFiles.length],
          storage_location: 'gdrive',
        })
      );

      if (activeModel) {
        const diagnosisCount = j === 1 ? 2 : 1;
        for (const template of finalizedDiagnosisTemplates.slice(0, diagnosisCount)) {
          await seedDiagnosisWithVisualization(
            finalizedCase.case_id,
            90 + j + template.confidenceOffset,
            template.diagnosis_text,
            template.findings,
          );
        }
      }

      // Create a report for the finalized case
      await reportRepo.save(
        reportRepo.create({
          case_id: finalizedCase.case_id,
          content: `Final report for case ${finalizedCase.case_id}. No significant abnormalities.`,
          is_final: true,
        })
      );
    }
  }

  console.log('Mock Data Seeding Completed: 15 Patients, 60 Cases created.');
};
