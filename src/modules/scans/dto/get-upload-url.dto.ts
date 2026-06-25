import { IsString, IsNotEmpty, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GetUploadUrlDto {
  @ApiProperty({ description: 'Case ID to associate the scan with', example: 'uuid' })
  @IsUUID()
  @IsNotEmpty()
  case_id!: string;

  @ApiProperty({ description: 'Original filename of the scan file', example: 'scan.dcm' })
  @IsString()
  @IsNotEmpty()
  filename!: string;
}
