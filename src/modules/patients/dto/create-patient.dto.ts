import { IsString, IsNotEmpty, IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePatientDto {
  @ApiProperty({ description: 'Clinic ID', example: 'CLINIC-001' })
  @IsString()
  @IsNotEmpty()
  clinic_id!: string;

  @ApiProperty({ description: 'Patient name', example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ description: 'Date of birth', example: '1980-05-15' })
  @IsDateString()
  @IsNotEmpty()
  date_of_birth!: string;

  @ApiProperty({ description: 'Gender', example: 'male' })
  @IsString()
  @IsNotEmpty()
  gender!: string;
}
