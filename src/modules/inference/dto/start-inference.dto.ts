import { IsUUID, IsNotEmpty, IsOptional, IsString, IsIn, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VisualizationTypeEnum } from '../../../common/enums/visualization-type.enum';

export class StartInferenceDto {
  @ApiProperty({ description: 'Scan ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  scan_id!: string;

  @ApiPropertyOptional({ description: 'Model version ID (uses active model if not specified)' })
  @IsUUID()
  @IsOptional()
  model_version_id?: string;

  @ApiPropertyOptional({ description: 'Job priority', example: 'normal' })
  @IsString()
  @IsIn(['low', 'normal', 'urgent'])
  @IsOptional()
  priority?: 'low' | 'normal' | 'urgent';

  @ApiPropertyOptional({ description: 'Requesting user ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsOptional()
  user_id?: string;

  @ApiPropertyOptional({ description: 'Testing/manual path: AI worker should skip preprocessing' })
  @IsBoolean()
  @IsOptional()
  preprocessing_bypassed?: boolean;

  @ApiPropertyOptional({ description: 'Testing/manual path: S3 path for already-preprocessed artifact/folder' })
  @IsString()
  @IsOptional()
  preprocessed_path?: string;

  @ApiPropertyOptional({ description: 'Optional preprocessing version/provenance for worker use' })
  @IsString()
  @IsOptional()
  preprocessing_version?: string;

  @ApiPropertyOptional({
    description: 'Visualization type to generate for this inference request',
    enum: [VisualizationTypeEnum.HEATMAP, VisualizationTypeEnum.BOUNDING_BOX],
  })
  @IsIn([VisualizationTypeEnum.HEATMAP, VisualizationTypeEnum.BOUNDING_BOX])
  @IsOptional()
  visualization_type?: VisualizationTypeEnum.HEATMAP | VisualizationTypeEnum.BOUNDING_BOX;

  @ApiPropertyOptional({
    description:
      'Optional source mode override for the AI worker (e.g. \'cached_results\' to bypass inference ' +
      'and replay saved local results). When set, overrides the default sourceMode derived from ' +
      'preprocessing_bypassed. Allowed values: cloud, preprocessed, cached_results.',
  })
  @IsString()
  @IsOptional()
  source_mode?: string;
}
