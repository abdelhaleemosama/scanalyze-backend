import { IsString, IsNotEmpty, IsNumber, IsOptional, IsObject, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateModelDto {
  @ApiProperty({ description: 'Model version number', example: 'v1.2.3' })
  @IsString()
  @IsNotEmpty()
  version_number!: string;

  @ApiProperty({ description: 'Model path in S3 or registry', example: 's3://models/v1.2.3/model.pt' })
  @IsString()
  @IsNotEmpty()
  model_path!: string;

  @ApiPropertyOptional({ description: 'Model accuracy score', example: 0.95 })
  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(1)
  accuracy?: number;

  @ApiPropertyOptional({ description: 'Model F1 score', example: 0.93 })
  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(1)
  f1_score?: number;

  @ApiPropertyOptional({ description: 'Additional model metrics', example: { precision: 0.94, recall: 0.92 } })
  @IsObject()
  @IsOptional()
  model_metrics?: Record<string, any>;
}
