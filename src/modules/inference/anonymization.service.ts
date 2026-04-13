import { Injectable } from '@nestjs/common';

export interface CaseMetadata {
  patient_id: string;
  case_id: string;
  assigned_doctor_id: string | null;
  patient_name?: string;
  [key: string]: unknown;
}

export interface AnonymizedMetadata {
  patient_id: null;
  case_id: string;
  assigned_doctor_id: null;
  patient_name: null;
  [key: string]: unknown;
}

@Injectable()
export class AnonymizationService {
  maskMetadata(caseMetadata: CaseMetadata): AnonymizedMetadata {
    return {
      ...caseMetadata,
      patient_id: null,
      assigned_doctor_id: null,
      patient_name: null,
    };
  }
}
