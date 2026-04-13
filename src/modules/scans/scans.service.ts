import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Scan } from './entities/scan.entity';
import { RegisterScanDto } from './dto/register-scan.dto';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class ScansService {
  constructor(
    @InjectRepository(Scan)
    private scanRepository: Repository<Scan>,
    private storageService: StorageService,
  ) {}

  async register(dto: RegisterScanDto) {
    const scan = this.scanRepository.create({
      case_id: dto.case_id,
      file_path: dto.file_path,
      storage_location: dto.storage_location,
      is_encrypted: dto.is_encrypted || false,
    });

    return this.scanRepository.save(scan);
  }

  async findByCase(caseId: string) {
    return this.scanRepository.find({
      where: { case_id: caseId },
      order: { ingestion_date: 'DESC' },
    });
  }

  async findOne(id: string) {
    const scan = await this.scanRepository.findOne({
      where: { scan_id: id },
      relations: ['case'],
    });

    if (!scan) {
      throw new NotFoundException('Scan not found');
    }

    return scan;
  }

  async getDownloadLink(scanId: string) {
    const scan = await this.findOne(scanId);
    const signedUrl = await this.storageService.getSignedDownloadUrl(scan.file_path);

    return {
      scan_id: scan.scan_id,
      file_path: scan.file_path,
      url: signedUrl,
      expires_in: 3600,
    };
  }

  async getUploadUrl(caseId: string, filename: string) {
    // Generate unique scan ID
    const scanId = require('crypto').randomUUID();
    
    // Construct file path: scans/{caseId}/{scanId}/{filename}
    const filePath = `scans/${caseId}/${scanId}/${filename}`;
    
    // Determine content type based on file extension
    const contentType = filename.toLowerCase().endsWith('.dcm') 
      ? 'application/dicom' 
      : 'application/octet-stream';
    
    // Get pre-signed upload URL from S3 (15 minutes expiration)
    const signedUrl = await this.storageService.getSignedUploadUrl(filePath, contentType, 900);

    return {
      scan_id: scanId,
      case_id: caseId,
      file_path: filePath,
      upload_url: signedUrl,
      expires_in: 900, // 15 minutes
    };
  }

  async delete(id: string) {
    const scan = await this.findOne(id);
    await this.scanRepository.remove(scan);
    return { message: 'Scan deleted successfully' };
  }
}
