import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ChatRoom, RoomStatus } from './entities/chat-room.entity';
import { Participant } from './entities/participant.entity';
import { CreateRoomDto, JoinRoomDto } from './dto/room.dto';
import { AuthService } from '../auth/auth.service';
import { v4 as uuidv4 } from 'uuid';
import { getRedisClient } from '../config/redis.config';

@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(ChatRoom)
    private roomRepo: Repository<ChatRoom>,
    @InjectRepository(Participant)
    private participantRepo: Repository<Participant>,
    private authService: AuthService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createRoom(dto: CreateRoomDto): Promise<{ publicId: string; ownerToken: string; sessionToken: string; expiresAt: Date }> {
    const ttlMinutes = parseInt(process.env.ROOM_TTL_MINUTES || '60');
    const publicId = this.generatePublicId();
    const passwordHash = await this.authService.hashPassword(dto.password);
    const ownerToken = uuidv4();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    const room = this.roomRepo.create({
      publicId,
      passwordHash,
      ownerToken,
      expiresAt,
      status: RoomStatus.ACTIVE,
    });
    await this.roomRepo.save(room);

    // Create owner participant
    const sessionToken = uuidv4();
    const participant = this.participantRepo.create({
      roomId: room.id,
      nickname: dto.nickname || 'Dono',
      sessionToken,
      isOwner: true,
    });
    await this.participantRepo.save(participant);

    // Set TTL in Redis
    const redis = getRedisClient();
    await redis.setex(`room:${publicId}`, ttlMinutes * 60, JSON.stringify({ id: room.id, expiresAt: expiresAt.toISOString() }));
    await redis.setex(`session:${sessionToken}`, ttlMinutes * 60, JSON.stringify({ participantId: participant.id, roomId: room.id, isOwner: true }));

    return { publicId, ownerToken, sessionToken, expiresAt };
  }

  async joinRoom(publicId: string, dto: JoinRoomDto): Promise<{ sessionToken: string; roomId: string; expiresAt: Date }> {
    const room = await this.roomRepo.findOne({ where: { publicId, status: RoomStatus.ACTIVE } });
    if (!room) {
      throw new NotFoundException('Sala não encontrada ou expirada');
    }

    if (new Date() > room.expiresAt) {
      throw new ForbiddenException('Sala expirada');
    }

    const isValid = await this.authService.verifyPassword(dto.password, room.passwordHash);
    if (!isValid) {
      throw new ForbiddenException('Senha incorreta');
    }

    const sessionToken = uuidv4();
    const participant = this.participantRepo.create({
      roomId: room.id,
      nickname: dto.nickname,
      sessionToken,
      isOwner: false,
    });
    await this.participantRepo.save(participant);

    // Set session TTL in Redis
    const ttlSeconds = Math.max(0, Math.floor((room.expiresAt.getTime() - Date.now()) / 1000));
    const redis = getRedisClient();
    await redis.setex(`session:${sessionToken}`, ttlSeconds, JSON.stringify({ participantId: participant.id, roomId: room.id, isOwner: false }));

    return { sessionToken, roomId: room.id, expiresAt: room.expiresAt };
  }

  async closeRoom(publicId: string, ownerToken: string): Promise<void> {
    const room = await this.roomRepo.findOne({ where: { publicId } });
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }
    if (room.ownerToken !== ownerToken) {
      throw new ForbiddenException('Token de proprietário inválido');
    }

    room.status = RoomStatus.CLOSED;
    room.closedAt = new Date();
    await this.roomRepo.save(room);

    // Invalidate in Redis
    const redis = getRedisClient();
    await redis.del(`room:${publicId}`);

    // Emit event to notify all connected clients
    this.eventEmitter.emit('room.closed', { publicId, reason: 'closed' });
  }

  async getRoomStatus(publicId: string): Promise<{ status: RoomStatus; expiresAt: Date; remainingSeconds: number }> {
    const room = await this.roomRepo.findOne({ where: { publicId } });
    if (!room) {
      throw new NotFoundException('Sala não encontrada');
    }

    const remainingSeconds = Math.max(0, Math.floor((room.expiresAt.getTime() - Date.now()) / 1000));
    return { status: room.status, expiresAt: room.expiresAt, remainingSeconds };
  }

  async findRoomByPublicId(publicId: string): Promise<ChatRoom | null> {
    return this.roomRepo.findOne({ where: { publicId } });
  }

  async findExpiredRooms(): Promise<ChatRoom[]> {
    return this.roomRepo.find({
      where: [
        { status: RoomStatus.ACTIVE, expiresAt: LessThanOrEqual(new Date()) },
      ],
    });
  }

  async deleteRoom(roomId: string): Promise<void> {
    await this.roomRepo.delete(roomId);
  }

  async getParticipantBySession(sessionToken: string): Promise<Participant | null> {
    return this.participantRepo.findOne({ where: { sessionToken }, relations: ['room'] });
  }

  async updateParticipantActivity(participantId: string): Promise<void> {
    await this.participantRepo.update(participantId, { lastActivity: new Date() });
  }

  private generatePublicId(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }
}
