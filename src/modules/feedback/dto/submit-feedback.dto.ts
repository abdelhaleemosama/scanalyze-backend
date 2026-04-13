import { IsUUID, IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SubmitFeedbackDto {
  @ApiProperty({ description: 'Case ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Feedback type', example: 'correction' })
  @IsString()
  @IsNotEmpty()
  feedback_type!: string;

  @ApiPropertyOptional({ description: 'Correct diagnosis' })
  @IsString()
  @IsOptional()
  correct_diagnosis?: string;

  @ApiPropertyOptional({ description: 'Description' })
  @IsString()
  @IsOptional()
  description?: string;
}
