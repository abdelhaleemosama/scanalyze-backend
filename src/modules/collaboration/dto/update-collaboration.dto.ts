import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateCollaborationDto {
  @ApiPropertyOptional({ description: 'Collaborator opinion' })
  @IsString()
  @IsOptional()
  opinion?: string;
}
