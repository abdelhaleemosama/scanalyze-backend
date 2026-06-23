import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import * as cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { CustomValidationPipe } from './common/pipes/validation.pipe';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

declare const module: any;

function parseAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw) {
    // Sensible local-dev default; production must set ALLOWED_ORIGINS explicitly.
    return ['http://localhost:5173', 'http://localhost:3001'];
  }
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();

  // Capture the raw request body so the inference callback guard can verify
  // its HMAC signature. Bound to 1MB so this can't be used to drive memory
  // pressure on unrelated endpoints; multipart upload routes don't pass
  // through these parsers.
  const rawBodySaver = (req: any, _res: any, buf: Buffer) => {
    if (buf && buf.length) req.rawBody = buf;
  };
  app.use(json({ limit: '1mb', verify: rawBodySaver }));
  app.use(urlencoded({ extended: true, limit: '1mb', verify: rawBodySaver }));
  app.use(cookieParser());

  app.useGlobalPipes(new CustomValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());

  const allowedOrigins = parseAllowedOrigins();
  app.enableCors({
    origin: (origin, callback) => {
      // Allow non-browser tools (curl, server-to-server) which omit Origin.
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} is not allowed by CORS`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Requested-With', 'X-Correlation-Id', 'X-CSRF-Token'],
    exposedHeaders: ['X-Correlation-Id'],
    maxAge: 600,
  });

  // Start server
  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  
  console.log(`Application is running on: http://localhost:${port}`);

  if (module.hot) {
    module.hot.accept();
    module.hot.dispose(async () => {
      await app.close();
    });
  }
}

bootstrap();
