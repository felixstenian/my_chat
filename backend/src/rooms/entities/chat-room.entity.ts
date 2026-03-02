import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany, Index } from 'typeorm';
import { Participant } from './participant.entity';
import { Message } from '../../messages/entities/message.entity';
import { MediaFile } from '../../media/entities/media-file.entity';

export enum RoomStatus {
  ACTIVE = 'active',
  CLOSED = 'closed',
  EXPIRED = 'expired',
}

@Entity('chat_rooms')
export class ChatRoom {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  @Index()
  publicId: string;

  @Column()
  passwordHash: string;

  @Column()
  ownerToken: string;

  @Column({ type: 'enum', enum: RoomStatus, default: RoomStatus.ACTIVE })
  status: RoomStatus;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date;

  @OneToMany(() => Participant, participant => participant.room, { cascade: true, onDelete: 'CASCADE' })
  participants: Participant[];

  @OneToMany(() => Message, message => message.room, { cascade: true, onDelete: 'CASCADE' })
  messages: Message[];

  @OneToMany(() => MediaFile, media => media.room, { cascade: true, onDelete: 'CASCADE' })
  mediaFiles: MediaFile[];
}
