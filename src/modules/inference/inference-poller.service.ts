import { Injectable, Inject } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { InferenceClientService } from './inference-client.service';
import { InferenceService } from './inference.service';

@Injectable()
export class InferencePollerService {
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

    console.log(`[InferencePoller] Running job poll check...`);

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
            console.log(`[InferencePoller] Checking stuck job: ${job.jobId}`);
            const status = await this.inferenceClientService.getJobStatus(job.jobId);

            if (status.status === 'completed') {
              console.log(`[InferencePoller] Job ${job.jobId} completed, triggering callback`);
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
              console.log(`[InferencePoller] Job ${job.jobId} timed out`);
              await this.inferenceService.markJobFailed(job.jobId, 'Timeout exceeded');
            } else {
              job.status = status.status;
              job.updatedAt = new Date().toISOString();
              await this.redisClient.setex(key, 86400, JSON.stringify(job));
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            console.error(`[InferencePoller] Error polling job ${job.jobId}:`, message);
          }
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('[InferencePoller] Error in poll cycle:', message);
    }
  }
}
