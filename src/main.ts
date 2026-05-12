import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { CustomValidationPipe } from './common/pipes/validation.pipe';

declare const module: any;

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();

  app.useGlobalPipes(new CustomValidationPipe());

  // Enable CORS
  app.enableCors();

  // Setup Bull Board for queue monitoring
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath('/admin/queues');

  // Get queue instances
  const inferenceQueue = app.get('BullQueue_inference');
  const scanQueue = app.get('BullQueue_scan-ingestion');

  createBullBoard({
    queues: [
      new BullAdapter(inferenceQueue),
      new BullAdapter(scanQueue),
    ],
    serverAdapter,
  });

  app.use('/admin/queues', serverAdapter.getRouter());

  // Start server
  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Bull Board is running on: http://localhost:${port}/admin/queues`);

  if (module.hot) {
    module.hot.accept();
    module.hot.dispose(async () => {
      await app.close();
    });
  }
}

bootstrap();
