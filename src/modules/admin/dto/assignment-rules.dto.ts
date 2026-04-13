import { IsObject, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class AssignmentRulesDto {
  @ApiPropertyOptional({ description: 'Assignment rules configuration' })
  @IsObject()
  @IsOptional()
  rules?: Record<string, unknown>;
}
