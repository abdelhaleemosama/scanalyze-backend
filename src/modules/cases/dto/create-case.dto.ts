import { IsUUID, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AssignmentTypeEnum } from '../../../common/enums/assignment-type.enum';

export class CreateCaseDto {
  @ApiProperty({ description: 'Patient ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  patient_id!: string;

  @ApiPropertyOptional({ description: 'Specialty ID' })
  @IsUUID()
  @IsOptional()
  specialty_id?: string;

  @ApiPropertyOptional({ description: 'Assignment type', enum: AssignmentTypeEnum })
  @IsEnum(AssignmentTypeEnum)
  @IsOptional()
  assignment_type?: AssignmentTypeEnum;
}
