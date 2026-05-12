import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StatusConfigDto {
  @ApiProperty({ description: 'Status name', example: 'New Scan' })
  @IsString()
  @IsNotEmpty()
  status_name!: string;
}
