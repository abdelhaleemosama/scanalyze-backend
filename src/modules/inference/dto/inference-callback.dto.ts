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

class VisualizationSourceData {
  @ApiProperty({ description: 'Reusable visualization-source artifact path' })
  @IsString()
  @IsNotEmpty()
  source_artifact_path!: string;

  @ApiPropertyOptional({ description: 'Visualization-source metadata' })
  @IsOptional()
  metadata?: Record<string, unknown>;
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

  @ApiPropertyOptional({ description: 'Job type', enum: ['inference', 'visualization'] })
  @IsEnum(['inference', 'visualization'])
  @IsOptional()
  jobType?: 'inference' | 'visualization';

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

  @ApiPropertyOptional({ description: 'Generated report text from the inference report generator' })
  @IsString()
  @IsOptional()
  generated_report?: string;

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

  @ApiPropertyOptional({ description: 'Reusable source artifact for future visualization-only jobs' })
  @ValidateNested()
  @Type(() => VisualizationSourceData)
  @IsOptional()
  visualization_source?: VisualizationSourceData;

  @ApiPropertyOptional({ description: 'Error message if failed' })
  @IsString()
  @IsOptional()
  error_message?: string;
}
