import { Module, Global, OnModuleDestroy, Inject } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: ConfigService) => {
        const redis = new Redis({
          host: configService.get<string>('redis.host'),
          port: configService.get<number>('redis.port'),
          password: configService.get<string>('redis.password') || undefined,
          retryStrategy: (times: number) => {
            const delay = Math.min(times * 50, 2000);
            console.log(`Redis reconnection attempt ${times}, waiting ${delay}ms`);
            return delay;
          },
          maxRetriesPerRequest: 3,
          enableReadyCheck: true,
          lazyConnect: false,
        });

        redis.on('connect', () => {
          console.log('Redis connected successfully');
        });

        redis.on('ready', () => {
          console.log('Redis ready to accept commands');
        });

        redis.on('error', (error) => {
          console.error('Redis connection error:', error.message);
        });

        redis.on('close', () => {
          console.warn('Redis connection closed');
        });

        redis.on('reconnecting', () => {
          console.log('Redis reconnecting...');
        });

        return redis;
      },
      inject: [ConfigService],
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  async onModuleDestroy() {
    await this.redis.quit();
    console.log('Redis connection closed gracefully');
  }
}
