import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { InferenceClientService } from './inference-client.service';
import { InferenceService } from './inference.service';

@Injectable()
export class InferencePollerService {
  private readonly logger = new Logger(InferencePollerService.name);

  constructor(
    @Inject('REDIS_CLIENT')
    private redisClient: Redis,
    private inferenceClientService: InferenceClientService,
    private inferenceService: InferenceService,
    private configService: ConfigService,
  ) {}

  @Cron('*/5 * * * *')
  async pollStuckJobs() {
    const pollInterval = this.configService.get<number>('INFERENCE_POLL_INTERVAL_MINUTES') || 5;
    const timeoutMinutes = this.configService.get<number>('INFERENCE_TIMEOUT_MINUTES') || 60;

    this.logger.debug('Running job poll check');

    try {
      const keys = await this.redisClient.keys('job:*');
      const now = Date.now();
      const timeoutMs = timeoutMinutes * 60 * 1000;
      const checkThresholdMs = 10 * 60 * 1000;

      for (const key of keys) {
        const jobData = await this.redisClient.get(key);
        if (!jobData) continue;

        const job = JSON.parse(jobData);
        const age = now - new Date(job.createdAt).getTime();

        if ((job.status === 'queued' || job.status === 'running') && age > checkThresholdMs) {
          try {
            this.logger.log(`Checking stuck job ${job.jobId}`);
            const status = await this.inferenceClientService.getJobStatus(job.jobId);

            if (status.status === 'completed') {
              this.logger.log(`Job ${job.jobId} completed, triggering callback`);
              await this.inferenceService.handleCallback({
                jobId: job.jobId,
                status: 'completed',
                confidence_score: status.confidence_score,
                diagnosis_text: status.diagnosis_text,
                findings: status.findings,
                result_file_path: status.result_file_path,
                visualizations: status.visualizations as any,
              });
            } else if (age > timeoutMs) {
              this.logger.warn(`Job ${job.jobId} timed out`);
              await this.inferenceService.markJobFailed(job.jobId, 'Timeout exceeded');
            } else {
              job.status = status.status;
              job.updatedAt = new Date().toISOString();
              await this.redisClient.setex(key, 86400, JSON.stringify(job));
            }
          } catch (error) {
            this.logger.error(
              `Error polling job ${job.jobId}: ${(error as Error).message}`,
              error instanceof Error ? error.stack : undefined,
            );
          }
        }
      }
    } catch (error) {
      this.logger.error(
        `Error in poll cycle: ${(error as Error).message}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
