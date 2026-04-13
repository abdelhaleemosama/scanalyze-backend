import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateReportDto {
  @ApiPropertyOptional({ description: 'Report content' })
  @IsString()
  @IsOptional()
  content?: string;
}
