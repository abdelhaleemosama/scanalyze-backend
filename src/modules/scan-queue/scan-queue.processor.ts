import { Process, Processor, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { ScanIngestionJobData } from './scan-queue.service';
import { DicomProcessorService } from './dicom-processor.service';

@Processor('scan-ingestion')
export class ScanQueueProcessor {
  private readonly logger = new Logger(ScanQueueProcessor.name);

  constructor(
    private dicomProcessor: DicomProcessorService,
    // TODO: Inject actual services when available
    // private storageService: StorageService,
    // private scansService: ScansService,
  ) {}

  @Process('process-scan')
  async processScan(job: Job<ScanIngestionJobData>) {
    const { scanId, fileS3Key } = job.data;

    this.logger.log(`Processing scan ${scanId}`);

    try {
      // Update scan status to processing
      // TODO: await this.scansService.updateStatus(scanId, 'processing');
      await job.progress(10);

      // Download DICOM from S3
      this.logger.log(`Downloading DICOM from S3: ${fileS3Key}`);
      // TODO: const dicomBuffer = await this.storageService.downloadFile(fileS3Key);
      
      // Mock buffer for demonstration - replace with actual S3 download
      const dicomBuffer = Buffer.from('mock-dicom-data');
      await job.progress(30);

      // Validate DICOM format
      this.logger.log(`Validating DICOM format`);
      const isValid = await this.dicomProcessor.validateDicom(dicomBuffer);
      
      if (!isValid) {
        throw new Error('Invalid DICOM format');
      }
      await job.progress(40);

      // Extract metadata
      this.logger.log(`Extracting DICOM metadata`);
      const metadata = await this.dicomProcessor.extractMetadata(dicomBuffer);
      await job.progress(50);

      // Generate thumbnail
      this.logger.log(`Generating thumbnail`);
      const thumbnail = await this.dicomProcessor.generateThumbnail(dicomBuffer);
      await job.progress(70);

      // Upload thumbnail to S3
      const thumbnailKey = `scans/thumbnails/${scanId}.jpg`;
      // TODO: await this.storageService.uploadFile(thumbnailKey, thumbnail, 'image/jpeg');
      await job.progress(80);

      // Update scan record with metadata
      // TODO: await this.scansService.update(scanId, {
      //   status: 'ready',
      //   metadata: metadata,
      //   thumbnail_path: thumbnailKey,
      //   processed_at: new Date(),
      // });
      await job.progress(100);

      this.logger.log(`Successfully processed scan ${scanId}`);

      return {
        success: true,
        scanId,
        metadata,
        thumbnailPath: thumbnailKey,
      };
    } catch (error) {
      this.logger.error(`Failed to process scan ${scanId}: ${(error as Error).message}`);
      
      // Update scan status to failed
      // TODO: await this.scansService.updateStatus(scanId, 'failed');
      
      throw error;
    }
  }

  @OnQueueActive()
  onActive(job: Job<ScanIngestionJobData>) {
    this.logger.log(`Processing scan ingestion job ${job.id}`);
  }

  @OnQueueCompleted()
  onCompleted(job: Job<ScanIngestionJobData>) {
    this.logger.log(`Scan ingestion job ${job.id} completed successfully`);
  }

  @OnQueueFailed()
  onFailed(job: Job<ScanIngestionJobData>, error: Error) {
    this.logger.error(`Scan ingestion job ${job.id} failed: ${error.message}`);
  }
}
