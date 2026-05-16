import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CollaboratorCommentDto {
  @ApiProperty({ description: 'Collaborator display name', example: 'Dr. Jane Smith (Neurology)' })
  @IsString()
  @IsNotEmpty()
  collaborator_name!: string;

  @ApiProperty({ description: 'Comment text', example: 'Lesion morphology suggests meningioma.' })
  @IsString()
  @IsNotEmpty()
  comment!: string;
}
