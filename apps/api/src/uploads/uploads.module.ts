import {
  BadRequestException,
  Controller,
  Module,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

function matchesMagicBytes(mimetype: string, buf: Buffer): boolean {
  if (!buf || buf.length < 4) return false;
  if (mimetype === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimetype === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimetype === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

@Controller('uploads')
export class UploadsController {
  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  upload(@UploadedFile() file?: { mimetype: string; originalname: string; size: number; buffer: Buffer }) {
    if (!file) {
      throw new BadRequestException('Yuklenecek dosya secilmedi.');
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException('Sadece JPG, PNG, WEBP ve PDF dosyalari yuklenebilir.');
    }
    if (!matchesMagicBytes(file.mimetype, file.buffer)) {
      throw new BadRequestException('Dosya icerigi beyan edilen format ile uyusmuyor.');
    }

    const uploadDir = path.resolve(process.cwd(), 'uploads');
    fs.mkdirSync(uploadDir, { recursive: true });
    const ext = EXT_MAP[file.mimetype] || '.bin';
    const filename = `${randomUUID()}${ext}`;
    fs.writeFileSync(path.join(uploadDir, filename), file.buffer);

    return {
      filename,
      url: `/uploads/${filename}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }
}

@Module({
  controllers: [UploadsController],
})
export class UploadsModule {}
