import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index, OneToOne } from 'typeorm';
import { ChatRoom } from '../../rooms/entities/chat-room.entity';
import { Participant } from '../../rooms/entities/participant.entity';
import { MediaFile } from '../../media/entities/media-file.entity';

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  SYSTEM = 'system',
}

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  roomId: string;

  @Column({ nullable: true })
  senderId: string;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  messageType: MessageType;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ nullable: true })
  mediaId: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => ChatRoom, room => room.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room: ChatRoom;

  @ManyToOne(() => Participant, participant => participant.messages, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'senderId' })
  sender: Participant;

  @OneToOne(() => MediaFile, { nullable: true })
  @JoinColumn({ name: 'mediaId' })
  media: MediaFile;
}
