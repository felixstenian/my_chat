import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { getRedisClient } from '../config/redis.config';

@Injectable()
export class AuthService {
  private readonly SALT_ROUNDS = 12;

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, this.SALT_ROUNDS);
  }

  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  async validateSession(sessionToken: string): Promise<{ participantId: string; roomId: string; isOwner: boolean } | null> {
    const redis = getRedisClient();
    const data = await redis.get(`session:${sessionToken}`);
    if (!data) return null;
    return JSON.parse(data);
  }

  async invalidateSession(sessionToken: string): Promise<void> {
    const redis = getRedisClient();
    await redis.del(`session:${sessionToken}`);
  }
}
