import { IsUUID, IsNotEmpty, IsOptional, IsString, IsIn } from 'class-validator';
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

  @ApiPropertyOptional({ description: 'Job priority', example: 'normal' })
  @IsString()
  @IsIn(['low', 'normal', 'urgent'])
  @IsOptional()
  priority?: 'low' | 'normal' | 'urgent';

  @ApiPropertyOptional({ description: 'Requesting user ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsOptional()
  user_id?: string;
}
