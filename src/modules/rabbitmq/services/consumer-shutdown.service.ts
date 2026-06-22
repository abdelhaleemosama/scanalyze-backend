import {
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';

/**
 * Coordinates graceful shutdown for RabbitMQ consumers.
 *
 * Consumers wrap each message handler in trackInFlight(...). When the
 * process receives SIGTERM/SIGINT, Nest invokes onApplicationShutdown
 * here BEFORE the @golevelup module tears down channels. We wait up to
 * RABBITMQ_SHUTDOWN_GRACE_MS for in-flight handlers to finish so they
 * can ack normally (or nack-requeue on their own error path) instead
 * of having their channel ripped out from under them.
 *
 * Handlers that don't finish in time are not forcibly killed; they're
 * abandoned and Rabbit will redeliver after consumer timeout because we
 * never acked. That matches the "at-least-once" guarantee the rest of
 * the system expects.
 */
@Injectable()
export class ConsumerShutdownService implements OnApplicationShutdown {
  private readonly logger = new Logger(ConsumerShutdownService.name);
  private inFlight = 0;
  private shuttingDown = false;
  private readonly waiters: Array<() => void> = [];

  isShuttingDown(): boolean {
    return this.shuttingDown;
  }

  async trackInFlight<T>(consumerName: string, fn: () => Promise<T>): Promise<T> {
    this.inFlight++;
    try {
      return await fn();
    } finally {
      this.inFlight--;
      if (this.inFlight === 0 && this.waiters.length > 0) {
        const pending = this.waiters.splice(0);
        for (const w of pending) w();
      }
      if (this.shuttingDown) {
        this.logger.log(
          `${consumerName} handler finished during shutdown; ${this.inFlight} still in flight`,
        );
      }
    }
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    this.shuttingDown = true;
    if (this.inFlight === 0) {
      this.logger.log(`Shutdown signal ${signal || ''}: no in-flight consumers; exiting`);
      return;
    }

    const graceMs = Number(process.env.RABBITMQ_SHUTDOWN_GRACE_MS || 30_000);
    this.logger.log(
      `Shutdown signal ${signal || ''}: waiting up to ${graceMs}ms for ${this.inFlight} in-flight consumer handler(s) to drain`,
    );

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        if (this.inFlight > 0) {
          this.logger.warn(
            `Shutdown grace expired with ${this.inFlight} handler(s) still in flight; they will be redelivered`,
          );
        }
        resolve();
      }, graceMs);

      this.waiters.push(() => {
        clearTimeout(timer);
        this.logger.log('All in-flight consumer handlers drained');
        resolve();
      });
    });
  }
}
