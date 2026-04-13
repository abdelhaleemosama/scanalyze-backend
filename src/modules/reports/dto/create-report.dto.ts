import { IsUUID, IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateReportDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Report content', example: 'Patient presents with...' })
  @IsString()
  @IsNotEmpty()
  content!: string;
}
