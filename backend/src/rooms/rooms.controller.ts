import { Controller, Post, Get, Body, Param, Headers, HttpCode } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { CreateRoomDto, JoinRoomDto } from './dto/room.dto';
import { Throttle } from '@nestjs/throttler';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async createRoom(@Body() dto: CreateRoomDto) {
    return this.roomsService.createRoom(dto);
  }

  @Post(':publicId/join')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async joinRoom(@Param('publicId') publicId: string, @Body() dto: JoinRoomDto) {
    return this.roomsService.joinRoom(publicId, dto);
  }

  @Post(':publicId/close')
  @HttpCode(200)
  async closeRoom(
    @Param('publicId') publicId: string,
    @Headers('x-owner-token') ownerToken: string,
  ) {
    await this.roomsService.closeRoom(publicId, ownerToken);
    return { success: true, message: 'Sala encerrada' };
  }

  @Get(':publicId/status')
  async getRoomStatus(@Param('publicId') publicId: string) {
    return this.roomsService.getRoomStatus(publicId);
  }
}
