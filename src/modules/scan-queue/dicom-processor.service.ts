import { Injectable, Logger } from '@nestjs/common';
import * as dicomParser from 'dicom-parser';
import * as sharp from 'sharp';

@Injectable()
export class DicomProcessorService {
  private readonly logger = new Logger(DicomProcessorService.name);

  async validateDicom(buffer: Buffer): Promise<boolean> {
    try {
      const dataSet = dicomParser.parseDicom(new Uint8Array(buffer));
      
      // Check for required DICOM tags
      const requiredTags = [
        'x00080060', // Modality
        'x00200013', // Instance Number
        'x00280010', // Rows
        'x00280011', // Columns
      ];

      for (const tag of requiredTags) {
        if (!dataSet.elements[tag]) {
          this.logger.warn(`Missing required DICOM tag: ${tag}`);
          return false;
        }
      }

      // Verify modality is CT
      const modality = dataSet.string('x00080060');
      if (modality !== 'CT') {
        this.logger.warn(`Invalid modality: ${modality}, expected CT`);
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(`DICOM validation failed: ${(error as Error).message}`);
      return false;
    }
  }

  async extractMetadata(buffer: Buffer): Promise<any> {
    try {
      const dataSet = dicomParser.parseDicom(new Uint8Array(buffer));

      const metadata = {
        modality: this.getStringValue(dataSet, 'x00080060'),
        studyDate: this.getStringValue(dataSet, 'x00080020'),
        studyTime: this.getStringValue(dataSet, 'x00080030'),
        studyDescription: this.getStringValue(dataSet, 'x00081030'),
        seriesDescription: this.getStringValue(dataSet, 'x0008103e'),
        instanceNumber: this.getStringValue(dataSet, 'x00200013'),
        sliceThickness: this.getStringValue(dataSet, 'x00180050'),
        kvp: this.getStringValue(dataSet, 'x00180060'),
        rows: this.getIntValue(dataSet, 'x00280010'),
        columns: this.getIntValue(dataSet, 'x00280011'),
        pixelSpacing: this.getStringValue(dataSet, 'x00280030'),
        bitsAllocated: this.getIntValue(dataSet, 'x00280100'),
        bitsStored: this.getIntValue(dataSet, 'x00280101'),
        manufacturer: this.getStringValue(dataSet, 'x00080070'),
        manufacturerModelName: this.getStringValue(dataSet, 'x00081090'),
      };

      return metadata;
    } catch (error) {
      this.logger.error(`Metadata extraction failed: ${(error as Error).message}`);
      throw error;
    }
  }

  async generateThumbnail(buffer: Buffer): Promise<Buffer> {
    try {
      const dataSet = dicomParser.parseDicom(new Uint8Array(buffer));

      // Get pixel data
      const pixelDataElement = dataSet.elements.x7fe00010;
      if (!pixelDataElement) {
        throw new Error('No pixel data found in DICOM');
      }

      const rows = dataSet.uint16('x00280010');
      const columns = dataSet.uint16('x00280011');
      const pixelData = new Uint16Array(
        dataSet.byteArray.buffer,
        pixelDataElement.dataOffset,
        pixelDataElement.length / 2
      );

      // Normalize to 8-bit
      const min = Math.min(...pixelData);
      const max = Math.max(...pixelData);
      const range = max - min;

      const normalized = new Uint8Array(pixelData.length);
      for (let i = 0; i < pixelData.length; i++) {
        normalized[i] = ((pixelData[i] - min) / range) * 255;
      }

      // Create thumbnail using sharp
      const thumbnail = await sharp(Buffer.from(normalized), {
        raw: {
          width: columns,
          height: rows,
          channels: 1,
        },
      })
        .resize(256, 256, { fit: 'inside' })
        .jpeg({ quality: 80 })
        .toBuffer();

      return thumbnail;
    } catch (error) {
      this.logger.error(`Thumbnail generation failed: ${(error as Error).message}`);
      throw error;
    }
  }

  private getStringValue(dataSet: any, tag: string): string {
    // Missing DICOM tags are common and expected; downgrade to debug so the
    // failure is still observable in verbose mode without spamming prod logs.
    try {
      return dataSet.string(tag) || '';
    } catch (error) {
      this.logger.debug(
        `DICOM tag ${tag} not readable as string: ${(error as Error).message}`,
      );
      return '';
    }
  }

  private getIntValue(dataSet: any, tag: string): number {
    try {
      return dataSet.uint16(tag) || 0;
    } catch (error) {
      this.logger.debug(
        `DICOM tag ${tag} not readable as uint16: ${(error as Error).message}`,
      );
      return 0;
    }
  }
}
