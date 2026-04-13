import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  app.use(helmet());

  app.enableCors({
    origin: configService.get<string[]>('app.allowedOrigins'),
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');

  // Enable API versioning
  app.enableVersioning({
    type: VersioningType.HEADER,
    header: 'X-API-Version',
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const config = new DocumentBuilder()
    .setTitle('Scanalyze API')
    .setDescription('Medical CT Scan AI Diagnosis Platform API')
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication endpoints')
    .addTag('users', 'User management')
    .addTag('patients', 'Patient records')
    .addTag('cases', 'Case management')
    .addTag('scans', 'CT scan metadata')
    .addTag('inference', 'AI inference orchestration')
    .addTag('feedback', 'Doctor feedback')
    .addTag('collaboration', 'Case collaboration')
    .addTag('reports', 'Medical reports')
    .addTag('audit', 'Audit logs')
    .addTag('admin', 'Admin settings')
    .addTag('dashboard', 'Dashboard metrics')
    .addTag('health', 'Health check')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get<number>('app.port') || 3000;
  await app.listen(port);

  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Swagger documentation: http://localhost:${port}/api/docs`);
  console.log(`API Version: 1.0`);
}

bootstrap();
