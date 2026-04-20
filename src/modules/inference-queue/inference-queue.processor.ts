import { Process, Processor, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InferenceJobData } from './inference-queue.service';

@Processor('inference')
export class InferenceQueueProcessor {
  private readonly logger = new Logger(InferenceQueueProcessor.name);

  @OnQueueActive()
  onActive(job: Job<InferenceJobData>) {
    this.logger.log(`Processing job ${job.id} for case ${job.data.caseId}`);
  }

  @OnQueueCompleted()
  onCompleted(job: Job<InferenceJobData>, result: any) {
    this.logger.log(`Job ${job.id} completed successfully`);
  }

  @OnQueueFailed()
  onFailed(job: Job<InferenceJobData>, error: Error) {
    this.logger.error(`Job ${job.id} failed: ${error.message}`);
  }

  // Note: Actual processing happens in AI service worker
  // This processor is for monitoring only
}
