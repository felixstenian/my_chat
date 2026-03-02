import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { RoomsModule } from '../rooms/rooms.module';
import { MessagesModule } from '../messages/messages.module';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [RoomsModule, MessagesModule, AuthModule, MediaModule],
  providers: [ChatGateway],
  exports: [ChatGateway],
})
export class WebsocketModule {}
