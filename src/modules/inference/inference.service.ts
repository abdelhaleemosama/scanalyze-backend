import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Redis from 'ioredis';
import { AiDiagnosis } from './entities/ai-diagnosis.entity';
import { Visualization } from './entities/visualization.entity';
import { ModelVersion } from './entities/model-version.entity';
import { Scan } from '../scans/entities/scan.entity';
import { Case } from '../cases/entities/case.entity';
import { Status } from '../cases/entities/status.entity';
import { CaseStatusHistory } from '../cases/entities/case-status-history.entity';
import { StartInferenceDto } from './dto/start-inference.dto';
import { InferenceCallbackDto } from './dto/inference-callback.dto';
import { StorageService } from '../storage/storage.service';
import { InferenceClientService } from './inference-client.service';
import { AnonymizationService } from './anonymization.service';
import { InferenceQueueService } from '../inference-queue/inference-queue.service';
import { CASE_STATUS_NAMES } from '../cases/constants/case-status.constants';
import { ScanInputType, SourceMode } from '../rabbitmq/schemas/message.schema';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

@Injectable()
export class InferenceService {
  constructor(
    @InjectRepository(AiDiagnosis)
    private aiDiagnosisRepository: Repository<AiDiagnosis>,
    @InjectRepository(Visualization)
    private visualizationRepository: Repository<Visualization>,
    @InjectRepository(ModelVersion)
    private modelVersionRepository: Repository<ModelVersion>,
    @InjectRepository(Scan)
    private scanRepository: Repository<Scan>,
    @InjectRepository(Case)
    private caseRepository: Repository<Case>,
    @InjectRepository(Status)
    private statusRepository: Repository<Status>,
    @InjectRepository(CaseStatusHistory)
    private caseStatusHistoryRepository: Repository<CaseStatusHistory>,
    private storageService: StorageService,
    private inferenceClientService: InferenceClientService,
    private inferenceQueueService: InferenceQueueService,
    private anonymizationService: AnonymizationService,
    @Inject('REDIS_CLIENT')
    private redisClient: Redis,
  ) {}

  private async updateCaseStatus(caseId: string, statusName: string): Promise<Status | null> {
    const status = await this.statusRepository.findOne({
      where: { status_name: statusName },
    });

    if (!status) {
      return null;
    }

    await this.caseRepository.update(caseId, {
      case_status_id: status.status_id,
    });

    await this.caseStatusHistoryRepository.save({
      case_id: caseId,
      status_id: status.status_id,
    });

    return status;
  }

  private async resolvePostInferenceStatus(caseId: string): Promise<Status | null> {
    const caseRecord = await this.caseRepository.findOne({
      where: { case_id: caseId },
      select: ['assigned_doctor_id'],
    });

    const statusName = caseRecord?.assigned_doctor_id
      ? CASE_STATUS_NAMES.ASSIGNED
      : CASE_STATUS_NAMES.UNASSIGNED;

    return this.statusRepository.findOne({
      where: { status_name: statusName },
    });
  }

  async startInference(dto: StartInferenceDto) {
    const scan = await this.scanRepository.findOne({
      where: { scan_id: dto.scan_id },
      relations: ['case'],
    });

    if (!scan) {
      throw new NotFoundException('Scan not found');
    }

    let modelVersion: ModelVersion | null;

    if (dto.model_version_id) {
      modelVersion = await this.modelVersionRepository.findOne({
        where: { model_version_id: dto.model_version_id },
      });
    } else {
      modelVersion = await this.modelVersionRepository.findOne({
        where: { is_active: true },
      });
    }

    if (!modelVersion) {
      throw new BadRequestException('No active model version found');
    }

    const caseMetadata = {
      patient_id: scan.case.patient_id,
      case_id: scan.case_id,
      assigned_doctor_id: scan.case.assigned_doctor_id,
    };

    const anonymizedMetadata = this.anonymizationService.maskMetadata(caseMetadata);
    
    const preprocessingBypassed = dto.preprocessing_bypassed || false;
    const inferenceFilePath = preprocessingBypassed && dto.preprocessed_path
      ? dto.preprocessed_path
      : scan.file_path;
    // Allow explicit source_mode override (e.g. 'cached_results' bypasses model inference)
    const sourceMode = dto.source_mode
      ? (dto.source_mode as SourceMode)
      : preprocessingBypassed ? SourceMode.PREPROCESSED : SourceMode.CLOUD;
    const scanInputType = preprocessingBypassed
      ? ScanInputType.PREPROCESSED
      : inferenceFilePath.endsWith('/')
        ? ScanInputType.S3_PREFIX
        : ScanInputType.OBJECT_URL;

    const signedUrl = scanInputType === ScanInputType.OBJECT_URL
      ? await this.storageService.getSignedDownloadUrl(inferenceFilePath, 900)
      : undefined;

    // Create diagnosis record
    const diagnosis = this.aiDiagnosisRepository.create({
      case_id: scan.case_id,
      model_version_id: modelVersion.model_version_id,
      confidence_score: 0,
      findings: 'Processing...',
      diagnosis_text: 'Inference in progress',
      is_primary: true,
    });

    await this.aiDiagnosisRepository.save(diagnosis);

    // Add job to queue instead of direct HTTP call
    const queueResult = await this.inferenceQueueService.addInferenceJob({
      scanId: scan.scan_id,
      caseId: scan.case_id,
      modelVersionId: modelVersion.model_version_id,
      modelVersion: modelVersion.version_number,
      modelArtifactPath: modelVersion.model_path,
      scanUrl: signedUrl,
      priority: dto.priority || 'normal',
      metadata: {
        patientIdMasked: anonymizedMetadata.case_id,
        studyDate: scan.case.created_at.toISOString().split('T')[0],
        modality: 'CT',
        bodyPart: 'CHEST',
        scanInputType,
        // Forward source mode so worker can detect cached_results without ambiguity
        ...(dto.source_mode ? { sourceMode: dto.source_mode } : {}),
        // Forward cached results path so CachedResultsProcessor knows where to read from
        ...(dto.source_mode === 'cached_results' && dto.preprocessed_path
          ? { cachedResultsPath: dto.preprocessed_path }
          : {}),
      },
      s3Key: scanInputType === ScanInputType.OBJECT_URL ? inferenceFilePath : undefined,
      sourceMode,
      scanInput: {
        type: scanInputType,
        scanUrl: signedUrl,
        s3Bucket: process.env.S3_BUCKET || process.env.AWS_S3_BUCKET || 'scanalyze-scans',
        s3Prefix: scanInputType === ScanInputType.S3_PREFIX ? inferenceFilePath : undefined,
        preprocessedPath: scanInputType === ScanInputType.PREPROCESSED ? inferenceFilePath : undefined,
        rawDicomPath: preprocessingBypassed ? scan.file_path : undefined,
      },
      preprocessingBypassed,
      preprocessingVersion: dto.preprocessing_version,
      userId: dto.user_id || 'system',
      visualizationType: dto.visualization_type,
    });

    const jobId = queueResult.jobId;

    // Store job data in Redis for tracking
    const jobData = {
      jobId,
      caseId: scan.case_id,
      scanId: scan.scan_id,
      diagnosisId: diagnosis.diagnosis_id,
      status: 'queued',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await this.redisClient.setex(`job:${jobId}`, 86400, JSON.stringify(jobData));

    // Update case status to ai_processing
    await this.updateCaseStatus(scan.case_id, CASE_STATUS_NAMES.AI_PROCESSING);

    return {
      jobId,
      status: 'queued',
      diagnosis_id: diagnosis.diagnosis_id,
      message: 'Inference job queued successfully',
    };
  }

  async requestVisualizationForDiagnosis(
    diagnosisId: string,
    visualizationType: VisualizationTypeEnum.HEATMAP | VisualizationTypeEnum.BOUNDING_BOX,
    userId?: string,
  ) {
    if (![VisualizationTypeEnum.HEATMAP, VisualizationTypeEnum.BOUNDING_BOX].includes(visualizationType)) {
      throw new BadRequestException('Unsupported visualization type');
    }

    const diagnosis = await this.aiDiagnosisRepository.findOne({
      where: { diagnosis_id: diagnosisId },
      relations: ['case', 'case.caseStatus'],
    });

    if (!diagnosis) {
      throw new NotFoundException('Diagnosis not found');
    }

    const caseRecord = diagnosis.case;
    const normalizedStatus = caseRecord.caseStatus?.status_name?.trim().toLowerCase();
    if (
      caseRecord.finalized_at ||
      normalizedStatus === CASE_STATUS_NAMES.FINALIZED.toLowerCase() ||
      normalizedStatus === CASE_STATUS_NAMES.ARCHIVED.toLowerCase()
    ) {
      throw new BadRequestException('Cannot request visualizations for finalized or archived cases');
    }

    const existingVisualization = await this.visualizationRepository.findOne({
      where: {
        diagnosis_id: diagnosisId,
        type: visualizationType,
      },
    });

    if (existingVisualization) {
      throw new BadRequestException('Visualization type already exists for this diagnosis');
    }

    const requestKey = `diagnosis:${diagnosisId}:visualization-request:${visualizationType}`;
    const existingRequest = await this.redisClient.get(requestKey);
    if (existingRequest) {
      throw new BadRequestException('Visualization type has already been requested for this diagnosis');
    }

    if (!diagnosis.visualization_source_artifact_path) {
      throw new BadRequestException('On-demand visualization is available for new AI results only.');
    }

    const job = await this.inferenceQueueService.addVisualizationJob({
      diagnosisId,
      caseId: diagnosis.case_id,
      visualizationType,
      sourceArtifactPath: diagnosis.visualization_source_artifact_path,
      priority: 'normal',
      userId: userId || 'system',
      metadata: {
        sourceCreatedAt: diagnosis.visualization_source_created_at?.toISOString?.(),
      },
    });

    const now = new Date().toISOString();
    await this.redisClient.setex(
      `job:${job.jobId}`,
      86400,
      JSON.stringify({
        jobId: job.jobId,
        caseId: diagnosis.case_id,
        diagnosisId,
        jobType: 'visualization',
        status: 'queued',
        visualizationType,
        createdAt: now,
        updatedAt: now,
      }),
    );

    await this.redisClient.set(
      requestKey,
      JSON.stringify({
        jobId: job.jobId,
        requestedAt: new Date().toISOString(),
      }),
    );

    return {
      ...job,
      diagnosis_id: diagnosisId,
      case_id: diagnosis.case_id,
      visualization_type: visualizationType,
    };
  }

  async getJobStatus(jobId: string) {
    // First check Redis cache
    const cachedJob = await this.redisClient.get(`job:${jobId}`);

    if (cachedJob) {
      const jobData = JSON.parse(cachedJob);
      
      // Also get queue status for more details
      const queueStatus = await this.inferenceQueueService.getJobStatus(jobId);
      
      if (queueStatus) {
        return {
          ...jobData,
          queueStatus: queueStatus.status,
          queueProgress: queueStatus.progress,
        };
      }
      
      return jobData;
    }

    // Fallback to queue service
    const queueStatus = await this.inferenceQueueService.getJobStatus(jobId);
    
    if (queueStatus) {
      return {
        jobId,
        status: queueStatus.status,
        progress: queueStatus.progress,
        data: queueStatus.data,
      };
    }

    // Last resort: try external service (for backward compatibility)
    try {
      const externalStatus = await this.inferenceClientService.getJobStatus(jobId);
      return externalStatus;
    } catch (error) {
      throw new NotFoundException('Job not found');
    }
  }

  async handleCallback(dto: InferenceCallbackDto) {
    console.log(
      `DEBUG handleCallback: jobId=${dto.jobId}, status=${dto.status}, ` +
      `jobType=${dto.jobType}, viz_count=${dto.visualizations?.length ?? 0}, ` +
      `has_findings=${!!dto.findings}, confidence=${dto.confidence_score}, ` +
      `error_message=${dto.error_message || 'none'}`,
    );
    if (dto.visualizations?.length) {
      for (let i = 0; i < Math.min(dto.visualizations.length, 3); i++) {
        const v = dto.visualizations[i];
        console.log(
          `DEBUG callback viz[${i}]: type=${v.type}, file_path=${(v.file_path || '').substring(0, 150)}`,
        );
      }
    }

    const cachedJob = await this.redisClient.get(`job:${dto.jobId}`);

    if (!cachedJob) {
      console.error(`DEBUG handleCallback: job NOT FOUND in Redis for jobId=${dto.jobId}`);
      throw new NotFoundException('Job not found');
    }

    const jobData = JSON.parse(cachedJob);
    console.log(
      `DEBUG handleCallback: Redis job found — diagnosisId=${jobData.diagnosisId}, ` +
      `caseId=${jobData.caseId}, jobType=${jobData.jobType}`,
    );
    const isVisualizationJob = jobData.jobType === 'visualization' || dto.jobType === 'visualization';

    if (dto.status === 'completed') {
      if (isVisualizationJob) {
        await this.saveVisualizationRows(jobData.diagnosisId, dto.visualizations || []);

        jobData.status = 'completed';
        jobData.updatedAt = new Date().toISOString();
        await this.redisClient.setex(`job:${dto.jobId}`, 86400, JSON.stringify(jobData));

        return { message: 'Visualization generated successfully' };
      }

      console.log(
        `DEBUG handleCallback: updating diagnosis ${jobData.diagnosisId} with inference results`,
      );

      await this.aiDiagnosisRepository.update(jobData.diagnosisId, {
        confidence_score: dto.confidence_score || 0,
        diagnosis_text: dto.diagnosis_text || 'No diagnosis provided',
        findings: dto.findings || 'No findings provided',
        generated_report: dto.generated_report?.trim() || null,
      });

      console.log(
        `DEBUG handleCallback: saving ${dto.visualizations?.length ?? 0} visualization rows ` +
        `for diagnosis ${jobData.diagnosisId}`,
      );
      await this.saveVisualizationRows(jobData.diagnosisId, dto.visualizations || []);

      if (dto.visualization_source?.source_artifact_path) {
        await this.aiDiagnosisRepository.update(jobData.diagnosisId, {
          visualization_source_artifact_path: dto.visualization_source.source_artifact_path,
          visualization_source_metadata: dto.visualization_source.metadata || null,
          visualization_source_created_at: new Date(),
        });
      }

      const status = await this.resolvePostInferenceStatus(jobData.caseId);

      if (status) {
        await this.updateCaseStatus(jobData.caseId, status.status_name);
      }

      jobData.status = 'completed';
      jobData.updatedAt = new Date().toISOString();
      await this.redisClient.setex(`job:${dto.jobId}`, 86400, JSON.stringify(jobData));

      return { message: 'Inference completed successfully' };
    } else {
      if (isVisualizationJob) {
        jobData.status = 'failed';
        jobData.error = dto.error_message || 'Unknown error';
        jobData.updatedAt = new Date().toISOString();
        await this.redisClient.setex(`job:${dto.jobId}`, 86400, JSON.stringify(jobData));

        return { message: 'Visualization failed', error: dto.error_message };
      }

      console.error(
        `DEBUG handleCallback FAILURE branch: diagnosisId=${jobData.diagnosisId}, ` +
        `error_message=${dto.error_message || 'Unknown error'}`,
      );

      await this.aiDiagnosisRepository.update(jobData.diagnosisId, {
        diagnosis_text: 'Inference failed',
        findings: dto.error_message || 'Unknown error',
      });

      const postInferenceStatus = await this.resolvePostInferenceStatus(jobData.caseId);

      if (postInferenceStatus) {
        await this.updateCaseStatus(jobData.caseId, postInferenceStatus.status_name);
      }

      jobData.status = 'failed';
      jobData.updatedAt = new Date().toISOString();
      await this.redisClient.setex(`job:${dto.jobId}`, 86400, JSON.stringify(jobData));

      return { message: 'Inference failed', error: dto.error_message };
    }
  }

  async getResultsByCase(caseId: string) {
    const diagnoses = await this.aiDiagnosisRepository.find({
      where: { case_id: caseId },
      relations: ['modelVersion'],
      order: { inference_timestamp: 'DESC' },
    });

    return this.attachVisualizationSources(diagnoses);
  }

  async getResultById(diagnosisId: string) {
    const diagnosis = await this.aiDiagnosisRepository.findOne({
      where: { diagnosis_id: diagnosisId },
      relations: ['modelVersion', 'case'],
    });

    if (!diagnosis) {
      throw new NotFoundException('Diagnosis not found');
    }

    const visualizations = await this.visualizationRepository.find({
      where: { diagnosis_id: diagnosisId },
    });

    return {
      ...diagnosis,
      visualizations,
      visualization_source: this.toVisualizationSource(diagnosis),
      has_visualization_source: Boolean(diagnosis.visualization_source_artifact_path),
    };
  }

  private async saveVisualizationRows(
    diagnosisId: string,
    visualizations: Array<{ type: string; coordinates_json?: Record<string, unknown>; file_path: string }>,
  ) {
    console.log(
      `DEBUG saveVisualizationRows: diagnosisId=${diagnosisId}, incoming count=${visualizations.length}`,
    );
    let saved = 0;
    let skipped = 0;
    for (const viz of visualizations) {
      const type = viz.type as VisualizationTypeEnum;
      const existing = await this.visualizationRepository.findOne({
        where: { diagnosis_id: diagnosisId, type, file_path: viz.file_path },
      });

      if (existing) {
        skipped++;
        continue;
      }

      const visualization = this.visualizationRepository.create({
        diagnosis_id: diagnosisId,
        type,
        coordinates_json: viz.coordinates_json || null,
        file_path: viz.file_path,
      });
      await this.visualizationRepository.save(visualization);
      saved++;
      console.log(
        `DEBUG saveVisualizationRows: SAVED type=${type}, file_path=${(viz.file_path || '').substring(0, 120)}`,
      );
    }
    console.log(
      `DEBUG saveVisualizationRows: done — saved=${saved}, skipped_duplicates=${skipped}, total=${visualizations.length}`,
    );
  }

  private async attachVisualizationSources(diagnoses: AiDiagnosis[]) {
    return diagnoses.map((diagnosis) => ({
      ...diagnosis,
      visualization_source: this.toVisualizationSource(diagnosis),
      has_visualization_source: Boolean(diagnosis.visualization_source_artifact_path),
    }));
  }

  private toVisualizationSource(diagnosis: AiDiagnosis) {
    if (!diagnosis.visualization_source_artifact_path) {
      return null;
    }

    return {
      diagnosis_id: diagnosis.diagnosis_id,
      case_id: diagnosis.case_id,
      source_artifact_path: diagnosis.visualization_source_artifact_path,
      metadata: diagnosis.visualization_source_metadata,
      created_at: diagnosis.visualization_source_created_at,
    };
  }

  async markJobFailed(jobId: string, reason: string) {
    const cachedJob = await this.redisClient.get(`job:${jobId}`);

    if (cachedJob) {
      const jobData = JSON.parse(cachedJob);
      jobData.status = 'failed';
      jobData.error = reason;
      jobData.updatedAt = new Date().toISOString();
      await this.redisClient.setex(`job:${jobId}`, 86400, JSON.stringify(jobData));
    }
  }

  async getModels() {
    return this.modelVersionRepository.find({
      order: { deployment_date: 'DESC' },
    });
  }

  async getActiveModel() {
    const activeModel = await this.modelVersionRepository.findOne({
      where: { is_active: true },
    });

    if (!activeModel) {
      throw new NotFoundException('No active model version found');
    }

    return activeModel;
  }

  async createModel(data: Partial<ModelVersion>) {
    // Check if version already exists
    const existing = await this.modelVersionRepository.findOne({
      where: { version_number: data.version_number },
    });

    if (existing) {
      throw new BadRequestException(`Model version ${data.version_number} already exists`);
    }

    const model = this.modelVersionRepository.create(data);
    return this.modelVersionRepository.save(model);
  }

  async deployModel(modelId: string) {
    const model = await this.modelVersionRepository.findOne({
      where: { model_version_id: modelId },
    });

    if (!model) {
      throw new NotFoundException('Model not found');
    }

    if (model.is_active) {
      throw new BadRequestException('Model is already active');
    }

    // Ensure only one model is active at a time
    await this.modelVersionRepository.update({ is_active: true }, { is_active: false });

    await this.modelVersionRepository.update(modelId, {
      is_active: true,
      deployment_date: new Date(),
    });

    return { message: 'Model deployed successfully', model_version: model.version_number };
  }

  async retireModel(modelId: string) {
    await this.modelVersionRepository.update(modelId, { is_active: false });
    return { message: 'Model retired successfully' };
  }

  // Queue management methods
  async cancelInferenceJob(jobId: string) {
    const cancelled = await this.inferenceQueueService.cancelJob(jobId);
    
    if (cancelled) {
      // Update Redis cache
      const cachedJob = await this.redisClient.get(`job:${jobId}`);
      if (cachedJob) {
        const jobData = JSON.parse(cachedJob);
        jobData.status = 'cancelled';
        jobData.updatedAt = new Date().toISOString();
        await this.redisClient.setex(`job:${jobId}`, 86400, JSON.stringify(jobData));
      }
      
      return { message: 'Job cancelled successfully' };
    }
    
    throw new BadRequestException('Cannot cancel job - it may be active or already completed');
  }

  async retryInferenceJob(jobId: string) {
    const retried = await this.inferenceQueueService.retryFailedJob(jobId);
    
    if (retried) {
      // Update Redis cache
      const cachedJob = await this.redisClient.get(`job:${jobId}`);
      if (cachedJob) {
        const jobData = JSON.parse(cachedJob);
        jobData.status = 'retrying';
        jobData.updatedAt = new Date().toISOString();
        await this.redisClient.setex(`job:${jobId}`, 86400, JSON.stringify(jobData));
      }
      
      return { message: 'Job retry initiated successfully' };
    }
    
    throw new BadRequestException('Cannot retry job - it may not be in failed state');
  }

  async getQueueMetrics() {
    return this.inferenceQueueService.getQueueMetrics();
  }

  /**
   * Regenerate S3 presigned URL for a job
   * 
   * Requirements:
   * - REQ-12.1: S3 URL regeneration
   * - REQ-9.1: 2-hour expiry
   * - REQ-12.3: POST /api/v1/inference/regenerate-url/:jobId endpoint
   * - REQ-12.4: Validate authentication token
   * - REQ-12.6: Log regeneration requests
   * - REQ-12.10: Rate limiting (10 requests per minute per scanId)
   * 
   * @param jobId - The job ID to regenerate URL for
   * @returns New presigned URL with 7200s expiry
   */
  async regeneratePresignedUrl(jobId: string) {
    // Get job data from Redis cache
    const cachedJob = await this.redisClient.get(`job:${jobId}`);

    if (!cachedJob) {
      throw new NotFoundException('Job not found');
    }

    const jobData = JSON.parse(cachedJob);
    const scanId = jobData.scanId;

    // Rate limiting: 10 requests per minute per scanId (REQ-12.10)
    const rateLimitKey = `ratelimit:presigned-url:${scanId}`;
    const currentCount = await this.redisClient.get(rateLimitKey);
    
    if (currentCount && parseInt(currentCount) >= 10) {
      throw new BadRequestException('Rate limit exceeded: maximum 10 requests per minute per scan');
    }

    // Increment rate limit counter
    const multi = this.redisClient.multi();
    multi.incr(rateLimitKey);
    multi.expire(rateLimitKey, 60); // 1 minute TTL
    await multi.exec();

    // Get scan details
    const scan = await this.scanRepository.findOne({
      where: { scan_id: scanId },
    });

    if (!scan) {
      throw new NotFoundException('Scan not found');
    }

    // Generate new S3 presigned URL with 7200 seconds (2 hours) expiry (REQ-9.1, REQ-12.1)
    const newPresignedUrl = await this.storageService.getSignedDownloadUrl(scan.file_path, 7200);

    // Log regeneration request (REQ-12.6)
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      component: 'InferenceService',
      message: 'Presigned URL regenerated',
      jobId,
      scanId,
      caseId: jobData.caseId,
    }));

    return {
      jobId,
      scanId,
      presignedUrl: newPresignedUrl,
      expiresIn: 7200, // 2 hours in seconds
      generatedAt: new Date().toISOString(),
    };
  }
}
