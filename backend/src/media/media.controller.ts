import { Controller, Post, Get, Param, Headers, UploadedFile, UseInterceptors, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaService } from './media.service';
import { AuthService } from '../auth/auth.service';
import { RoomsService } from '../rooms/rooms.service';
import { MessagesService } from '../messages/messages.service';
import { MessageType } from '../messages/entities/message.entity';
import { Throttle } from '@nestjs/throttler';

@Controller('rooms/:publicId/media')
export class MediaController {
  constructor(
    private readonly mediaService: MediaService,
    private readonly authService: AuthService,
    private readonly roomsService: RoomsService,
    private readonly messagesService: MessagesService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 50 * 1024 * 1024 },
  }))
  async uploadMedia(
    @Param('publicId') publicId: string,
    @Headers('authorization') authHeader: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Arquivo não enviado');
    }

    const sessionToken = authHeader?.replace('Bearer ', '');
    if (!sessionToken) {
      throw new UnauthorizedException('Token de sessão requerido');
    }

    const session = await this.authService.validateSession(sessionToken);
    if (!session) {
      throw new UnauthorizedException('Sessão inválida');
    }

    const room = await this.roomsService.findRoomByPublicId(publicId);
    if (!room || room.id !== session.roomId) {
      throw new UnauthorizedException('Acesso negado a esta sala');
    }

    const mediaFile = await this.mediaService.uploadMedia(room.id, file, room.expiresAt);
    
    // Create message for the media
    const messageType = mediaFile.mimeType.startsWith('image/') ? MessageType.IMAGE : MessageType.VIDEO;
    const message = await this.messagesService.createMessage({
      roomId: room.id,
      senderId: session.participantId,
      messageType,
      mediaId: mediaFile.id,
    });

    const mediaUrl = await this.mediaService.getMediaUrl(mediaFile.id);

    return {
      success: true,
      mediaId: mediaFile.id,
      messageId: message.id,
      mediaUrl,
      mimeType: mediaFile.mimeType,
    };
  }

  @Get(':mediaId')
  async getMediaUrl(
    @Param('publicId') publicId: string,
    @Param('mediaId') mediaId: string,
    @Headers('authorization') authHeader: string,
  ) {
    const sessionToken = authHeader?.replace('Bearer ', '');
    if (!sessionToken) {
      throw new UnauthorizedException('Token de sessão requerido');
    }

    const session = await this.authService.validateSession(sessionToken);
    if (!session) {
      throw new UnauthorizedException('Sessão inválida');
    }

    const url = await this.mediaService.getMediaUrl(mediaId);
    return { url };
  }
}
