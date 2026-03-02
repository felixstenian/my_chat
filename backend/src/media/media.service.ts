import { Injectable, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MediaFile } from './entities/media-file.entity';
import { getMinioClient, MINIO_BUCKET, MINIO_PUBLIC_URL, PUBLIC_READ_POLICY } from '../config/minio.config';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50MB

@Injectable()
export class MediaService implements OnModuleInit {
  constructor(
    @InjectRepository(MediaFile)
    private mediaRepo: Repository<MediaFile>,
  ) {}

  async onModuleInit() {
    // Garantir que o bucket existe e tem política pública na inicialização
    await this.ensureBucketExists();
  }

  async uploadMedia(
    roomId: string,
    file: Express.Multer.File,
    expiresAt: Date,
  ): Promise<MediaFile> {
    const mimeType = this.detectMimeType(file);
    
    // Validate file type
    if (!ALLOWED_IMAGE_TYPES.includes(mimeType) && !ALLOWED_VIDEO_TYPES.includes(mimeType)) {
      throw new BadRequestException('Tipo de arquivo não permitido');
    }

    // Validate file size
    const isImage = ALLOWED_IMAGE_TYPES.includes(mimeType);
    const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE;
    if (file.size > maxSize) {
      throw new BadRequestException(`Arquivo muito grande. Máximo: ${isImage ? '10MB' : '50MB'}`);
    }

    // Generate storage path
    const ext = path.extname(file.originalname) || this.getExtensionFromMime(mimeType);
    const storagePath = `${roomId}/${uuidv4()}${ext}`;

    // Upload to MinIO
    const minio = getMinioClient();
    await this.ensureBucketExists();
    await minio.putObject(MINIO_BUCKET, storagePath, file.buffer, file.size, {
      'Content-Type': mimeType,
    });

    // Save record
    const mediaFile = this.mediaRepo.create({
      roomId,
      storagePath,
      mimeType,
      fileSize: file.size,
      expiresAt,
    });

    return this.mediaRepo.save(mediaFile);
  }

  async getMediaUrl(mediaId: string): Promise<string> {
    const media = await this.mediaRepo.findOne({ where: { id: mediaId } });
    if (!media) {
      throw new BadRequestException('Mídia não encontrada');
    }

    // Retornar URL pública direta (bucket com política de leitura pública)
    return `${MINIO_PUBLIC_URL}/${MINIO_BUCKET}/${media.storagePath}`;
  }

  async deleteMediaByRoom(roomId: string): Promise<void> {
    const mediaFiles = await this.mediaRepo.find({ where: { roomId } });
    const minio = getMinioClient();

    for (const media of mediaFiles) {
      try {
        await minio.removeObject(MINIO_BUCKET, media.storagePath);
      } catch (e) {
        console.error(`Failed to delete media ${media.storagePath}:`, e);
      }
    }

    await this.mediaRepo.delete({ roomId });
  }

  private async ensureBucketExists(): Promise<void> {
    const minio = getMinioClient();
    try {
      const exists = await minio.bucketExists(MINIO_BUCKET);
      if (!exists) {
        await minio.makeBucket(MINIO_BUCKET);
        console.log(`Bucket ${MINIO_BUCKET} created`);
      }
      
      // Definir política de leitura pública para o bucket
      await minio.setBucketPolicy(MINIO_BUCKET, JSON.stringify(PUBLIC_READ_POLICY));
      console.log(`Public read policy set for bucket ${MINIO_BUCKET}`);
    } catch (error) {
      console.error('Error setting up MinIO bucket:', error);
    }
  }

  private detectMimeType(file: Express.Multer.File): string {
    // Check file signature (magic bytes)
    const buffer = file.buffer;
    
    // JPEG
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return 'image/jpeg';
    }
    // PNG
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return 'image/png';
    }
    // GIF
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return 'image/gif';
    }
    // WebP
    if (buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50) {
      return 'image/webp';
    }
    // MP4 (ftyp)
    if (buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70) {
      return 'video/mp4';
    }
    // WebM
    if (buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3) {
      return 'video/webm';
    }

    // Fallback to declared mime type
    return file.mimetype;
  }

  private getExtensionFromMime(mimeType: string): string {
    const map: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/gif': '.gif',
      'video/mp4': '.mp4',
      'video/webm': '.webm',
    };
    return map[mimeType] || '';
  }
}
