import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../common/pagination/pagination.dto';

export class FilterPatientsDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Partial patient clinic ID' })
  @IsOptional()
  @IsString()
  clinic_id?: string;

  @ApiPropertyOptional({ description: 'Partial patient clinic ID or name' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Patient gender', enum: ['M', 'F'] })
  @IsOptional()
  @IsEnum(['M', 'F'])
  gender?: 'M' | 'F';

  @ApiPropertyOptional({
    description: 'Smart patient fetch criteria',
    enum: ['newestPatients', 'latestCase', 'latestCaseUpdate'],
  })
  @IsOptional()
  @IsEnum(['newestPatients', 'latestCase', 'latestCaseUpdate'])
  sortBy?: 'newestPatients' | 'latestCase' | 'latestCaseUpdate';

  @ApiPropertyOptional({ description: 'Minimum patient age', minimum: 0, maximum: 130 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(130)
  minAge?: number;

  @ApiPropertyOptional({ description: 'Exclusive maximum patient age', minimum: 1, maximum: 131 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(131)
  maxAge?: number;

  @ApiPropertyOptional({ description: 'Filter by latest case update from date (ISO date)' })
  @IsOptional()
  @IsDateString()
  latestCaseUpdatedFrom?: string;

  @ApiPropertyOptional({ description: 'Filter by latest case update to date (ISO date)' })
  @IsOptional()
  @IsDateString()
  latestCaseUpdatedTo?: string;
}
