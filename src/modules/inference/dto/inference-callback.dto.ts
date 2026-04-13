import { IsString, IsNotEmpty, IsNumber, IsEnum, IsArray, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class VisualizationData {
  @ApiProperty({ description: 'Visualization type' })
  @IsString()
  @IsNotEmpty()
  type!: string;

  @ApiPropertyOptional({ description: 'Coordinates JSON' })
  @IsOptional()
  coordinates_json?: Record<string, unknown>;

  @ApiProperty({ description: 'File path in S3' })
  @IsString()
  @IsNotEmpty()
  file_path!: string;
}

export class InferenceCallbackDto {
  @ApiProperty({ description: 'Job ID', example: 'job-123' })
  @IsString()
  @IsNotEmpty()
  jobId!: string;

  @ApiProperty({ description: 'Job status', enum: ['completed', 'failed'] })
  @IsEnum(['completed', 'failed'])
  @IsNotEmpty()
  status!: 'completed' | 'failed';

  @ApiPropertyOptional({ description: 'Confidence score' })
  @IsNumber()
  @IsOptional()
  confidence_score?: number;

  @ApiPropertyOptional({ description: 'Diagnosis text' })
  @IsString()
  @IsOptional()
  diagnosis_text?: string;

  @ApiPropertyOptional({ description: 'Findings' })
  @IsString()
  @IsOptional()
  findings?: string;

  @ApiPropertyOptional({ description: 'Result file path' })
  @IsString()
  @IsOptional()
  result_file_path?: string;

  @ApiPropertyOptional({ description: 'Visualizations array', type: [VisualizationData] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VisualizationData)
  @IsOptional()
  visualizations?: VisualizationData[];

  @ApiPropertyOptional({ description: 'Error message if failed' })
  @IsString()
  @IsOptional()
  error_message?: string;
}
