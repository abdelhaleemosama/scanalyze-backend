import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from '../enums/error-code.enum';
import { AppException } from '../exceptions/app.exception';

export class S3KeyHelper {
  private static readonly SCAN_KEY_PATTERN = /^scans\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/.+$/;
  private static readonly VISUALIZATION_KEY_PATTERN = /^visualizations\/[a-f0-9-]{36}\/.+$/;

  static generateScanKey(caseId: string, scanId: string, filename: string): string {
    if (!caseId || !scanId || !filename) {
      throw new AppException(
        'Invalid parameters for scan key generation',
        400,
        ErrorCode.INVALID_S3_KEY,
      );
    }
    
    const sanitizedFilename = this.sanitizeFilename(filename);
    return `scans/${caseId}/${scanId}/${sanitizedFilename}`;
  }

  static generateVisualizationKey(diagnosisId: string, filename: string): string {
    if (!diagnosisId || !filename) {
      throw new AppException(
        'Invalid parameters for visualization key generation',
        400,
        ErrorCode.INVALID_S3_KEY,
      );
    }
    
    const sanitizedFilename = this.sanitizeFilename(filename);
    return `visualizations/${diagnosisId}/${sanitizedFilename}`;
  }

  static validateScanKey(key: string): boolean {
    return this.SCAN_KEY_PATTERN.test(key);
  }

  static validateVisualizationKey(key: string): boolean {
    return this.VISUALIZATION_KEY_PATTERN.test(key);
  }

  static validateKey(key: string): void {
    if (!this.validateScanKey(key) && !this.validateVisualizationKey(key)) {
      throw new AppException(
        'Invalid S3 key format',
        400,
        ErrorCode.INVALID_S3_KEY,
        { key },
      );
    }
  }

  private static sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  static extractCaseIdFromScanKey(key: string): string | null {
    const match = key.match(/^scans\/([a-f0-9-]{36})\//);
    return match ? match[1] : null;
  }

  static extractScanIdFromScanKey(key: string): string | null {
    const match = key.match(/^scans\/[a-f0-9-]{36}\/([a-f0-9-]{36})\//);
    return match ? match[1] : null;
  }

  static extractDiagnosisIdFromVisualizationKey(key: string): string | null {
    const match = key.match(/^visualizations\/([a-f0-9-]{36})\//);
    return match ? match[1] : null;
  }
}
