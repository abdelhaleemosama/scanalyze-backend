import { IsUUID, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartInferenceDto {
  @ApiProperty({ description: 'Scan ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  scan_id!: string;

  @ApiPropertyOptional({ description: 'Model version ID (uses active model if not specified)' })
  @IsUUID()
  @IsOptional()
  model_version_id?: string;
}
