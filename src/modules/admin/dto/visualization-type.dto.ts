import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { VisualizationTypeEnum } from '../../../common/enums/visualization-type.enum';

export class VisualizationTypeDto {
  @ApiProperty({
    description: 'AI visualization type used for queued inference jobs',
    enum: [VisualizationTypeEnum.BOUNDING_BOX, VisualizationTypeEnum.HEATMAP],
    example: VisualizationTypeEnum.HEATMAP,
  })
  @IsIn([VisualizationTypeEnum.BOUNDING_BOX, VisualizationTypeEnum.HEATMAP])
  visualization_type!: VisualizationTypeEnum.BOUNDING_BOX | VisualizationTypeEnum.HEATMAP;
}
