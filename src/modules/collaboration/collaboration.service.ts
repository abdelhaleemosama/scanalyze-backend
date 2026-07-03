import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Collaboration } from './entities/collaboration.entity';
import { CreateCollaborationDto } from './dto/create-collaboration.dto';
import { UpdateCollaborationDto } from './dto/update-collaboration.dto';
import { CollaboratorCommentDto } from './dto/collaborator-comment.dto';
import { CollaborationLinkHelper } from '../../common/utils/collaboration-link.helper';
import { Case } from '../cases/entities/case.entity';
import { CaseStatusHistory } from '../cases/entities/case-status-history.entity';
import { Status } from '../cases/entities/status.entity';
import { CASE_STATUS_NAMES } from '../cases/constants/case-status.constants';

@Injectable()
export class CollaborationService {
  private readonly logger = new Logger(CollaborationService.name);

  constructor(
    @InjectRepository(Collaboration)
    private collaborationRepository: Repository<Collaboration>,
    private configService: ConfigService,
  ) {}

  /**
   * Doctor creates a collaboration invite.
   * Generates a signed URL token with 8-hour TTL.
   */
  async create(dto: CreateCollaborationDto, doctorId: string) {
    const token = CollaborationLinkHelper.generateSecureToken();
    const baseUrl =
      this.configService.get<string>('FRONTEND_BASE_URL') ||
      this.configService.get<string>('APP_BASE_URL') ||
      'http://localhost:3001';
    // The link points to the frontend collaborate route — it embeds the token
    const collaborationLink = `${baseUrl}/collaborate/${token}`;

    // Always default to 8 hours TTL regardless of any provided timestamp
    const expiryDate = CollaborationLinkHelper.calculateExpiryDate(8);

    return this.collaborationRepository.manager.transaction(async (manager) => {
      const [caseRecord, collaborationPendingStatus] = await Promise.all([
        manager.findOne(Case, { where: { case_id: dto.case_id } }),
        manager.findOne(Status, {
          where: { status_name: CASE_STATUS_NAMES.COLLABORATION_PENDING },
        }),
      ]);

      if (!caseRecord) {
        throw new NotFoundException('Case not found');
      }

      if (!collaborationPendingStatus) {
        throw new NotFoundException('Collaboration Pending status not found');
      }

      const collaboration = manager.create(Collaboration, {
        case_id: dto.case_id,
        doctor_inviter_id: doctorId,
        collaborator_name: 'External collaborator',
        collaboration_link: collaborationLink,
        expiry_timestamp: expiryDate,
        opinion: null,
        message: dto.message || null,
      });

      if (!caseRecord.finalized_at) {
        caseRecord.case_status_id = collaborationPendingStatus.status_id;
        await manager.save(Case, caseRecord);
        await manager.save(CaseStatusHistory, {
          case_id: dto.case_id,
          status_id: collaborationPendingStatus.status_id,
        });
      }

      return manager.save(Collaboration, collaboration);
    });
  }

  /**
   * Public endpoint — validate token and return read-only case data.
   * No authentication required. Throws 403 if expired.
   */
  async getCollaborationByToken(token: string) {
    if (!CollaborationLinkHelper.validateToken(token)) {
      throw new BadRequestException('Invalid collaboration token format');
    }

    const collaboration = await this.collaborationRepository.findOne({
      where: { collaboration_link: Like(`%/${token}`) },
      relations: ['doctorInviter', 'case', 'case.patient', 'case.caseStatus'],
    });

    if (!collaboration) {
      throw new NotFoundException('Collaboration link not found');
    }

    if (CollaborationLinkHelper.isLinkExpired(collaboration.expiry_timestamp)) {
      throw new ForbiddenException('This collaboration link has expired (8-hour TTL)');
    }

    const scans = await this.collaborationRepository.manager
      .createQueryBuilder()
      .select('scan')
      .from('scan', 'scan')
      .where('scan.case_id = :caseId', { caseId: collaboration.case_id })
      .orderBy('scan.ingestion_date', 'DESC')
      .getMany();

    return {
      collaboration_id: collaboration.collaboration_id,
      collaborator_name: collaboration.collaborator_name,
      message: collaboration.message,
      expiry_timestamp: collaboration.expiry_timestamp,
      invited_by: collaboration.doctorInviter?.username ?? 'Unknown',
      case: {
        created_at: collaboration.case?.created_at,
        scans,
      },
      // Existing collaborator opinion/comments stored on this record
      opinion: collaboration.opinion,
    };
  }

  /**
   * Public endpoint — collaborator submits a comment/opinion identified by name.
   * Validates token and TTL before saving.
   */
  async submitComment(token: string, dto: CollaboratorCommentDto) {
    if (!CollaborationLinkHelper.validateToken(token)) {
      throw new BadRequestException('Invalid collaboration token format');
    }

    const collaboration = await this.collaborationRepository.findOne({
      where: { collaboration_link: Like(`%/${token}`) },
    });

    if (!collaboration) {
      throw new NotFoundException('Collaboration link not found');
    }

    if (CollaborationLinkHelper.isLinkExpired(collaboration.expiry_timestamp)) {
      throw new ForbiddenException('This collaboration link has expired (8-hour TTL)');
    }

    // Append comment to the opinion field as JSON array string. If the
    // stored value is corrupted (manual DB edit, schema drift) treat it as
    // empty but log the discard so we don't quietly throw away data.
    let existing: Array<{ author: string; text: string; time: string }> = [];
    try {
      existing = collaboration.opinion ? JSON.parse(collaboration.opinion) : [];
    } catch (error) {
      this.logger.warn(
        `Collaboration ${collaboration.collaboration_id} has unparseable opinion JSON; resetting (${(error as Error).message})`,
      );
      existing = [];
    }

    existing.push({
      author: dto.collaborator_name,
      text: dto.comment,
      time: new Date().toISOString(),
    });

    collaboration.opinion = JSON.stringify(existing);
    await this.collaborationRepository.save(collaboration);

    return { message: 'Comment submitted successfully' };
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
