import { ValidationPipe as NestValidationPipe } from '@nestjs/common';

export const validationPipeConfig = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: {
    enableImplicitConversion: true,
  },
};

export class CustomValidationPipe extends NestValidationPipe {
  constructor() {
    super(validationPipeConfig);
  }
}
