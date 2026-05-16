import { IsUUID, IsString, IsNotEmpty, IsBoolean, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReportDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Report content', example: 'Patient presents with...' })
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({ description: 'Whether this report is final' })
  @IsBoolean()
  @IsOptional()
  is_final?: boolean;
}
