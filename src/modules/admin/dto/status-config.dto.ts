import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StatusConfigDto {
  @ApiProperty({ description: 'Status name', example: 'pending' })
  @IsString()
  @IsNotEmpty()
  status_name!: string;
}
