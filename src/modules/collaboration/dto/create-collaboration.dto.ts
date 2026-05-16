import { IsUUID, IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateCollaborationDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Optional message for collaborators', example: 'Please review this case urgently', required: false })
  @IsString()
  @IsOptional()
  message?: string;
}


