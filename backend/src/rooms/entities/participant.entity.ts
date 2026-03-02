import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index, OneToMany } from 'typeorm';
import { ChatRoom } from './chat-room.entity';
import { Message } from '../../messages/entities/message.entity';

@Entity('participants')
export class Participant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  roomId: string;

  @Column()
  nickname: string;

  @Column({ unique: true })
  @Index()
  sessionToken: string;

  @Column({ default: false })
  isOwner: boolean;

  @CreateDateColumn()
  joinedAt: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  lastActivity: Date;

  @ManyToOne(() => ChatRoom, room => room.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'roomId' })
  room: ChatRoom;

  @OneToMany(() => Message, message => message.sender)
  messages: Message[];
}
