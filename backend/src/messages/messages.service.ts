import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message, MessageType } from './entities/message.entity';
import * as xss from 'xss';

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private messageRepo: Repository<Message>,
  ) {}

  async createMessage(data: {
    roomId: string;
    senderId: string;
    content?: string;
    messageType: MessageType;
    mediaId?: string;
  }): Promise<Message> {
    const sanitizedContent = data.content ? xss.filterXSS(data.content) : null;
    
    const message = this.messageRepo.create({
      roomId: data.roomId,
      senderId: data.senderId,
      content: sanitizedContent,
      messageType: data.messageType,
      mediaId: data.mediaId,
    });
    
    return this.messageRepo.save(message);
  }

  async getMessagesByRoom(roomId: string): Promise<Message[]> {
    return this.messageRepo.find({
      where: { roomId },
      relations: ['sender', 'media'],
      order: { createdAt: 'ASC' },
    });
  }

  async deleteMessagesByRoom(roomId: string): Promise<void> {
    await this.messageRepo.delete({ roomId });
  }
}
