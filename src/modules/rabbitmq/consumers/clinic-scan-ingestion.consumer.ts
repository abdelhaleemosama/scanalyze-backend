import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RabbitSubscribe, Nack, MessageHandlerErrorBehavior } from '@golevelup/nestjs-rabbitmq';
import { ConsumeMessage } from 'amqplib';
import { promises as fs } from 'fs';
import { basename, join } from 'path';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { RABBITMQ_CONFIG } from '../rabbitmq.config';
import {
  MessageSchemaParser,
  ScanIngestionMessage,
} from '../schemas/message.schema';
import { Patient } from '../../patients/entities/patient.entity';
import { Case } from '../../cases/entities/case.entity';
import { Status } from '../../cases/entities/status.entity';
import { CaseStatusHistory } from '../../cases/entities/case-status-history.entity';
import { Scan } from '../../scans/entities/scan.entity';
import { InferenceService } from '../../inference/inference.service';
import { StorageService } from '../../storage/storage.service';
import { CASE_STATUS_NAMES } from '../../cases/constants/case-status.constants';
import { AssignmentTypeEnum } from '../../../common/enums/assignment-type.enum';
import { StructuredLoggerService } from '../../../common/logging';
import { ConsumerShutdownService } from '../services/consumer-shutdown.service';

enum ErrorType {
  TRANSIENT = 'transient',
  PERMANENT = 'permanent',
}

interface ErrorClassification {
  type: ErrorType;
  reason: string;
}

@Injectable()
export class ClinicScanIngestionConsumer {
  private readonly logger = new Logger(ClinicScanIngestionConsumer.name);
  private readonly structuredLogger: StructuredLoggerService;

  constructor(
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(Status)
    private readonly statusRepository: Repository<Status>,
    @InjectRepository(CaseStatusHistory)
    private readonly caseStatusHistoryRepository: Repository<CaseStatusHistory>,
    @InjectRepository(Scan)
    private readonly scanRepository: Repository<Scan>,
    private readonly inferenceService: InferenceService,
    private readonly storageService: StorageService,
    private readonly shutdown: ConsumerShutdownService,
    structuredLoggerService: StructuredLoggerService,
  ) {
    this.structuredLogger = structuredLoggerService.setComponent('ClinicScanIngestionConsumer');
  }

  @RabbitSubscribe({
    exchange: RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
    routingKey: RABBITMQ_CONFIG.ROUTING_KEY_SCAN,
    queue: RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
    queueOptions: {
      durable: true,
      arguments: {
        'x-message-ttl': RABBITMQ_CONFIG.SCAN_INGESTION_MESSAGE_TTL,
        'x-dead-letter-exchange': RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
        'x-dead-letter-routing-key': RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED,
      },
    },
    errorBehavior: MessageHandlerErrorBehavior.NACK,
    allowNonJsonMessages: false,
  })
  async handleScanIngestion(
    message: ScanIngestionMessage,
    amqpMsg: ConsumeMessage,
  ): Promise<void | Nack> {
    const correlationId = message?.correlationId || message?.scanId || message?.patient?.clinicId || uuidv4();

    if (this.shutdown.isShuttingDown()) {
      this.logger.warn(
        `[${correlationId}] Refusing new scan ingestion during shutdown; requeueing`,
      );
      return new Nack(true);
    }

    return this.shutdown.trackInFlight('ClinicScanIngestionConsumer', async () => {
      this.logger.log(
        `[${correlationId}] Received clinic scan folder ${message.fileSource?.uri}`,
      );

      this.structuredLogger.logMessageConsume(
        RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
        message.scanId || message.fileSource?.uri || correlationId,
        correlationId,
        {
          patient_clinic_id: message.patient?.clinicId,
          scan_folder: message.fileSource?.uri,
        },
      );

      try {
        await this.validateMessage(message);
        await this.ingestScan(message, correlationId);

        this.structuredLogger.logMessageAck(
          RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
          message.scanId || message.fileSource?.uri || correlationId,
          correlationId,
        );
      } catch (error) {
        const classification = this.classifyError(error as Error);
        await this.handleError(error as Error, classification, message, amqpMsg, correlationId);
      }
    });
  }

  private async validateMessage(message: ScanIngestionMessage): Promise<void> {
    const validation = await MessageSchemaParser.validateScanIngestionMessage(message);
    if (!validation.valid) {
      throw new Error(
        `Message validation failed: ${validation.errors
          .map((error) => `${error.field}: ${error.message}`)
          .join('; ')}`,
      );
    }
  }

  private async ingestScan(
    message: ScanIngestionMessage,
    correlationId: string,
  ): Promise<void> {
    const patient = await this.resolvePatient(message);
    const caseRecord = await this.resolveCase(message, patient.patient_id);
    const internalScanId = this.resolveInternalScanId(message);
    const existingScan = message.scanId && this.isUuid(message.scanId)
      ? await this.scanRepository.findOne({ where: { scan_id: message.scanId } })
      : null;
    const messageMeta = (message.metadata || {}) as Record<string, any>;
    const storageLocation = (messageMeta.storageLocation as string) || 's3';
    const scanFilePath = storageLocation === 's3'
      ? this.normalizeFolderPath(message.fileSource.uri)
      : message.fileSource.uri;

    const scan = existingScan || this.scanRepository.create();
    scan.scan_id = existingScan?.scan_id || internalScanId;
    scan.case_id = caseRecord.case_id;
    scan.file_path = scanFilePath;
    scan.storage_location = storageLocation;
    scan.is_encrypted = false;

    const savedScan = await this.scanRepository.save(scan);

    await this.ensureStatusHistory(caseRecord.case_id, CASE_STATUS_NAMES.NEW_SCAN);
    await this.startInference(savedScan.scan_id, message, correlationId);
  }

  private async resolvePatient(message: ScanIngestionMessage): Promise<Patient> {
    const existing = await this.patientRepository.findOne({
      where: { clinic_id: message.patient.clinicId },
    });
    if (existing) return existing;

    const patient = this.patientRepository.create({
      clinic_id: message.patient.clinicId,
      name: message.patient.name,
      gender: message.patient.gender,
      date_of_birth: new Date(message.patient.dateOfBirth),
    });

    return this.patientRepository.save(patient);
  }

  private async resolveCase(
    message: ScanIngestionMessage,
    patientId: string,
  ): Promise<Case> {
    if (message.caseId) {
      const existingCase = await this.caseRepository.findOne({
        where: { case_id: message.caseId },
      });
      if (existingCase) return existingCase;
    }

    const newScanStatus = await this.statusRepository.findOne({
      where: { status_name: CASE_STATUS_NAMES.NEW_SCAN },
    });

    if (!newScanStatus) {
      throw new Error('New Scan status not found');
    }

    const caseRecord = this.caseRepository.create({
      patient_id: patientId,
      specialty_id: null,
      case_status_id: newScanStatus.status_id,
      assignment_type: AssignmentTypeEnum.AUTO,
      assigned_doctor_id: null,
    });

    const savedCase = await this.caseRepository.save(caseRecord);
    await this.caseStatusHistoryRepository.save({
      case_id: savedCase.case_id,
      status_id: newScanStatus.status_id,
    });

    return savedCase;
  }

  private resolveInternalScanId(message: ScanIngestionMessage): string {
    if (message.scanId && this.isUuid(message.scanId)) {
      return message.scanId;
    }

    return uuidv4();
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private normalizeFolderPath(path: string): string {
    return path.endsWith('/') ? path : `${path}/`;
  }

  private async pullAndUploadScanFolder(
    message: ScanIngestionMessage,
    caseId: string,
    scanId: string,
    correlationId: string,
  ): Promise<string> {
    if (message.fileSource.type !== 's3') {
      throw new Error('unsupported file source type for raw scan folder mirroring');
    }

    const sourceUri = message.fileSource.uri;
    const mirroredPrefix = `scans/${caseId}/${scanId}/`;

    if (await this.isLocalDirectory(sourceUri)) {
      const dicomFiles = await this.listDicomFiles(sourceUri);
      if (dicomFiles.length === 0) {
        throw new Error(`No DICOM files found in clinic scan folder: ${sourceUri}`);
      }

      this.logger.log(
        `[${correlationId}] Mirroring ${dicomFiles.length} DICOM files from ${sourceUri} to ${mirroredPrefix}`,
      );

      for (const filePath of dicomFiles) {
        const body = await fs.readFile(filePath);
        const key = `${mirroredPrefix}${basename(filePath)}`;
        await this.storageService.uploadBuffer(key, body, 'application/dicom');
      }

      return mirroredPrefix;
    }

    this.logger.log(
      `[${correlationId}] Using existing S3 scan folder reference ${sourceUri}`,
    );
    return this.normalizeFolderPath(sourceUri);
  }

  private async isLocalDirectory(path: string): Promise<boolean> {
    try {
      return (await fs.stat(path)).isDirectory();
    } catch (error) {
      // ENOENT is the expected "not present locally" answer; anything else
      // (permissions, IO error) is worth surfacing so it doesn't masquerade
      // as "not a local directory" forever.
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') {
        this.logger.warn(
          `Failed to stat candidate local directory ${path}: ${(error as Error).message}`,
        );
      }
      return false;
    }
  }

  private async listDicomFiles(root: string): Promise<string[]> {
    const entries = await fs.readdir(root, { withFileTypes: true });
    const files = await Promise.all(entries.map(async (entry) => {
      const entryPath = join(root, entry.name);
      if (entry.isDirectory()) {
        return this.listDicomFiles(entryPath);
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.dcm')) {
        return [entryPath];
      }
      return [];
    }));

    return files.flat().sort();
  }

  private async ensureStatusHistory(caseId: string, statusName: string): Promise<void> {
    const status = await this.statusRepository.findOne({ where: { status_name: statusName } });
    if (!status) return;

    await this.caseRepository.update(caseId, {
      case_status_id: status.status_id,
    });

    await this.caseStatusHistoryRepository.save({
      case_id: caseId,
      status_id: status.status_id,
    });
  }

  private async startInference(
    scanId: string,
    message: ScanIngestionMessage,
    correlationId: string,
  ): Promise<void> {
    try {
      // Check if the ingestion message signals cached_results mode via metadata
      const messageMeta = (message.metadata || {}) as Record<string, any>;
      const sourceModeOverride = messageMeta.sourceMode as string | undefined;
      const cachedResultsPath = (messageMeta.cachedResultsPath as string | undefined)
        || message.preprocessing.artifactLocation;

      const result = await this.inferenceService.startInference({
        scan_id: scanId,
        priority: message.priority,
        preprocessing_bypassed: message.preprocessing.alreadyPreprocessed,
        preprocessed_path: cachedResultsPath || message.preprocessing.artifactLocation,
        preprocessing_version: message.preprocessing.preprocessingVersion,
        user_id: undefined,
        // Forward source mode override when set (e.g. 'cached_results')
        ...(sourceModeOverride ? { source_mode: sourceModeOverride } : {}),
        // Forward visualization type from ingestion message
        visualization_type: message.visualizationType as any,
      });

      this.logger.log(
        `[${correlationId}] Queued inference job ${result.jobId} for scan ${scanId}` +
        (sourceModeOverride ? ` (sourceMode=${sourceModeOverride})` : ''),
      );
    } catch (error) {
      throw error;
    }
  }

  private classifyError(error: Error): ErrorClassification {
    const message = error.message.toLowerCase();
    const permanentPatterns = [
      'message validation failed',
      'missing artifact location',
      'new scan status not found',
      'unsupported file source type',
      'no active model version found',
    ];

    if (permanentPatterns.some((pattern) => message.includes(pattern))) {
      return { type: ErrorType.PERMANENT, reason: 'Permanent ingestion error' };
    }

    return { type: ErrorType.TRANSIENT, reason: 'Transient ingestion error' };
  }

  private async handleError(
    error: Error,
    classification: ErrorClassification,
    message: ScanIngestionMessage,
    amqpMsg: ConsumeMessage,
    correlationId: string,
  ): Promise<void> {
    this.logger.error(
      `[${correlationId}] Failed to ingest scan folder ${message.fileSource?.uri}: ${error.message}`,
    );

    this.structuredLogger.logMessageNack(
      RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
      message.scanId || message.fileSource?.uri || correlationId,
      correlationId,
      classification.type === ErrorType.TRANSIENT,
      classification.reason,
    );

    throw new Nack(classification.type === ErrorType.TRANSIENT);
  }
}
