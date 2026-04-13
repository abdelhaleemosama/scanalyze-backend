import { IsUUID, IsString, IsNotEmpty, IsBoolean, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterScanDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'S3 file path/key', example: 'scans/case-id/scan-id/scan.dcm' })
  @IsString()
  @IsNotEmpty()
  file_path!: string;

  @ApiProperty({ description: 'Storage location', example: 's3://scanalyze-bucket' })
  @IsString()
  @IsNotEmpty()
  storage_location!: string;

  @ApiPropertyOptional({ description: 'Is file encrypted', example: false })
  @IsBoolean()
  @IsOptional()
  is_encrypted?: boolean;
}
