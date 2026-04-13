import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Collaboration } from './entities/collaboration.entity';
import { CreateCollaborationDto } from './dto/create-collaboration.dto';
import { UpdateCollaborationDto } from './dto/update-collaboration.dto';
import { CollaborationLinkHelper } from '../../common/utils/collaboration-link.helper';

@Injectable()
export class CollaborationService {
  constructor(
    @InjectRepository(Collaboration)
    private collaborationRepository: Repository<Collaboration>,
    private configService: ConfigService,
  ) {}

  async create(dto: CreateCollaborationDto, doctorId: string) {
    const token = CollaborationLinkHelper.generateSecureToken();
    const baseUrl = this.configService.get<string>('app.baseUrl');
    const collaborationLink = CollaborationLinkHelper.generateCollaborationLink(baseUrl!, token);
    
    const expiryDate = dto.expiry_timestamp 
      ? new Date(dto.expiry_timestamp)
      : CollaborationLinkHelper.calculateExpiryDate(7);

    const collaboration = this.collaborationRepository.create({
      case_id: dto.case_id,
      doctor_inviter_id: doctorId,
      collaborator_name: dto.collaborator_name,
      collaboration_link: collaborationLink,
      expiry_timestamp: expiryDate,
      opinion: null,
      message: dto.message || null,
    });

    return this.collaborationRepository.save(collaboration);
  }

  async findByCase(caseId: string) {
    return this.collaborationRepository.find({
      where: { case_id: caseId },
      relations: ['doctorInviter'],
      order: { expiry_timestamp: 'DESC' },
    });
  }

  async update(id: string, dto: UpdateCollaborationDto) {
    const collaboration = await this.collaborationRepository.findOne({
      where: { collaboration_id: id },
    });

    if (!collaboration) {
      throw new NotFoundException('Collaboration not found');
    }

    if (CollaborationLinkHelper.isLinkExpired(collaboration.expiry_timestamp)) {
      throw new BadRequestException('Collaboration link has expired');
    }

    if (dto.opinion) {
      collaboration.opinion = dto.opinion;
    }

    return this.collaborationRepository.save(collaboration);
  }

  async delete(id: string) {
    const collaboration = await this.collaborationRepository.findOne({
      where: { collaboration_id: id },
    });

    if (!collaboration) {
      throw new NotFoundException('Collaboration not found');
    }

    await this.collaborationRepository.remove(collaboration);
    return { message: 'Collaboration ended successfully' };
  }
}
