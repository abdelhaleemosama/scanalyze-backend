import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, retry, catchError } from 'rxjs';

export interface SubmitJobPayload {
  scan_url: string;
  case_id_masked: string | null;
  model_version_id: string;
  callback_url: string;
}

export interface JobStatusResponse {
  jobId: string;
  status: string;
  confidence_score?: number;
  diagnosis_text?: string;
  findings?: string;
  generated_report?: string;
  result_file_path?: string;
  visualizations?: unknown[];
  error_message?: string;
}

@Injectable()
export class InferenceClientService {
  private baseUrl: string;

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>('AI_INFERENCE_BASE_URL') || '';
  }

  async submitJob(payload: SubmitJobPayload): Promise<{ jobId: string }> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .post<{ jobId: string }>(`${this.baseUrl}/jobs`, payload)
          .pipe(
          retry({ count: 3, delay: 1000 }),
          catchError((error) => {
            const message = error instanceof Error ? error.message : 'Unknown error';
            throw new InternalServerErrorException(
              `Inference service error: ${message}`,
            );
          }),
        ),
      );
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to submit inference job: ${message}`,
      );
    }
  }

  async getJobStatus(jobId: string): Promise<JobStatusResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<JobStatusResponse>(`${this.baseUrl}/jobs/${jobId}`)
          .pipe(
          catchError((error) => {
            const message = error instanceof Error ? error.message : 'Unknown error';
            throw new InternalServerErrorException(
              `Failed to get job status: ${message}`,
            );
          }),
        ),
      );
      return response.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to get job status: ${message}`,
      );
    }
  }
}
