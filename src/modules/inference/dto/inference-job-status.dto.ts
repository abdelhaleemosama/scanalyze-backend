import { ApiProperty } from '@nestjs/swagger';

export class InferenceJobStatusDto {
  @ApiProperty({ description: 'Job ID' })
  jobId!: string;

  @ApiProperty({ description: 'Job status' })
  status!: string;

  @ApiProperty({ description: 'Case ID' })
  caseId!: string;

  @ApiProperty({ description: 'Scan ID' })
  scanId!: string;

  @ApiProperty({ description: 'Created timestamp' })
  createdAt!: string;

  @ApiProperty({ description: 'Updated timestamp' })
  updatedAt!: string;
}
