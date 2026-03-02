import { DataSource } from 'typeorm';
import { ChatRoom } from '../rooms/entities/chat-room.entity';
import { Participant } from '../rooms/entities/participant.entity';
import { Message } from '../messages/entities/message.entity';
import { MediaFile } from '../media/entities/media-file.entity';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'chat',
  password: process.env.DB_PASSWORD || 'chat123',
  database: process.env.DB_NAME || 'ephemeral_chat',
  entities: [ChatRoom, Participant, Message, MediaFile],
  migrations: ['src/migrations/*.ts'],
});
