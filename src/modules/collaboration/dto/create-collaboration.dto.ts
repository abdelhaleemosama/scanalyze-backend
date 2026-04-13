import { IsUUID, IsString, IsNotEmpty, IsDateString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCollaborationDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Collaborator name', example: 'Dr. Jane Smith' })
  @IsString()
  @IsNotEmpty()
  collaborator_name!: string;

  @ApiProperty({ description: 'Expiry timestamp', example: '2024-12-31T23:59:59Z' })
  @IsDateString()
  @IsNotEmpty()
  expiry_timestamp!: string;

  @ApiProperty({ description: 'Optional message for the collaborator', example: 'Please review this case urgently', required: false })
  @IsString()
  @IsOptional()
  message?: string;
}
