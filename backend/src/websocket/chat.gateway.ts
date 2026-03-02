import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';
import { RoomsService } from '../rooms/rooms.service';
import { MessagesService } from '../messages/messages.service';
import { AuthService } from '../auth/auth.service';
import { MediaService } from '../media/media.service';
import { MessageType } from '../messages/entities/message.entity';
import { RoomStatus } from '../rooms/entities/chat-room.entity';

interface AuthenticatedSocket extends Socket {
  data: {
    participantId: string;
    roomId: string;
    nickname: string;
    isOwner: boolean;
    publicId: string;
  };
}

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private connectedClients: Map<string, AuthenticatedSocket> = new Map();

  constructor(
    private roomsService: RoomsService,
    private messagesService: MessagesService,
    private authService: AuthService,
    private mediaService: MediaService,
  ) {}

  async handleConnection(client: Socket) {
    console.log(`Client connecting: ${client.id}`);
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    console.log(`Client disconnected: ${client.id}`);
    if (client.data?.publicId) {
      this.connectedClients.delete(client.id);
      client.leave(`room:${client.data.publicId}`);
    }
  }

  @SubscribeMessage('join:room')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { sessionToken: string; publicId: string },
  ) {
    try {
      const session = await this.authService.validateSession(data.sessionToken);
      if (!session) {
        client.emit('error', { message: 'Sessão inválida' });
        return;
      }

      const participant = await this.roomsService.getParticipantBySession(data.sessionToken);
      if (!participant || participant.room.status !== RoomStatus.ACTIVE) {
        client.emit('error', { message: 'Sala não disponível' });
        return;
      }

      // Store client data
      client.data = {
        participantId: session.participantId,
        roomId: session.roomId,
        nickname: participant.nickname,
        isOwner: session.isOwner,
        publicId: data.publicId,
      };

      this.connectedClients.set(client.id, client);
      client.join(`room:${data.publicId}`);

      // Get existing messages
      const messages = await this.messagesService.getMessagesByRoom(session.roomId);
      const formattedMessages = await Promise.all(messages.map(async (msg) => {
        let mediaUrl = null;
        if (msg.mediaId) {
          try {
            mediaUrl = await this.mediaService.getMediaUrl(msg.mediaId);
          } catch (e) {}
        }
        return {
          id: msg.id,
          content: msg.content,
          messageType: msg.messageType,
          nickname: msg.sender?.nickname || 'Sistema',
          isOwner: msg.sender?.isOwner || false,
          createdAt: msg.createdAt,
          mediaUrl,
          mimeType: msg.media?.mimeType,
        };
      }));

      client.emit('room:joined', {
        success: true,
        isOwner: session.isOwner,
        nickname: participant.nickname,
        messages: formattedMessages,
        expiresAt: participant.room.expiresAt,
      });

      // Notify others
      client.to(`room:${data.publicId}`).emit('participant:joined', {
        nickname: participant.nickname,
      });

    } catch (error) {
      console.error('Join room error:', error);
      client.emit('error', { message: 'Erro ao entrar na sala' });
    }
  }

  @SubscribeMessage('message:send')
  async handleMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { content: string },
  ) {
    if (!client.data?.roomId) {
      client.emit('error', { message: 'Não autenticado na sala' });
      return;
    }

    try {
      const message = await this.messagesService.createMessage({
        roomId: client.data.roomId,
        senderId: client.data.participantId,
        content: data.content,
        messageType: MessageType.TEXT,
      });

      await this.roomsService.updateParticipantActivity(client.data.participantId);

      this.server.to(`room:${client.data.publicId}`).emit('message:new', {
        id: message.id,
        content: message.content,
        messageType: message.messageType,
        nickname: client.data.nickname,
        isOwner: client.data.isOwner,
        createdAt: message.createdAt,
      });
    } catch (error) {
      console.error('Send message error:', error);
      client.emit('error', { message: 'Erro ao enviar mensagem' });
    }
  }

  @SubscribeMessage('media:sent')
  async handleMediaSent(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { mediaId: string; messageId: string; mediaUrl: string; mimeType: string },
  ) {
    if (!client.data?.roomId) return;

    const messageType = data.mimeType.startsWith('image/') ? MessageType.IMAGE : MessageType.VIDEO;

    this.server.to(`room:${client.data.publicId}`).emit('message:new', {
      id: data.messageId,
      content: null,
      messageType,
      nickname: client.data.nickname,
      isOwner: client.data.isOwner,
      createdAt: new Date(),
      mediaUrl: data.mediaUrl,
      mimeType: data.mimeType,
    });
  }

  // Event listener for room closed events
  @OnEvent('room.closed')
  async handleRoomClosedEvent(payload: { publicId: string; reason: 'closed' | 'expired' }) {
    await this.notifyRoomClosed(payload.publicId, payload.reason);
  }

  // Called by worker or event emitter
  async notifyRoomClosed(publicId: string, reason: 'closed' | 'expired') {
    console.log(`Notifying room ${publicId} closed with reason: ${reason}`);
    
    // Emit to all clients in the room
    this.server.to(`room:${publicId}`).emit('room:closed', {
      message: reason === 'closed' ? 'O dono encerrou o chat' : 'O chat expirou',
      reason,
    });

    // Disconnect all clients from this room
    const sockets = await this.server.in(`room:${publicId}`).fetchSockets();
    console.log(`Disconnecting ${sockets.length} clients from room ${publicId}`);
    for (const socket of sockets) {
      socket.disconnect(true);
    }
  }
}
