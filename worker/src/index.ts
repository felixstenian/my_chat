import { Pool } from 'pg';
import Redis from 'ioredis';
import * as Minio from 'minio';
import { io } from 'socket.io-client';

// Configuration
const CLEANUP_INTERVAL_MS = parseInt(process.env.CLEANUP_INTERVAL_MS || '60000'); // 1 minute
const BACKEND_URL = process.env.BACKEND_URL || 'http://backend:4000';

// Database connection
const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USER || 'chat',
  password: process.env.DB_PASSWORD || 'chat123',
  database: process.env.DB_NAME || 'ephemeral_chat',
});

// Redis connection
const redis = new Redis({
  host: process.env.REDIS_HOST || 'redis',
  port: parseInt(process.env.REDIS_PORT || '6379'),
});

// MinIO connection
const minio = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || 'minio',
  port: parseInt(process.env.MINIO_PORT || '9000'),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
});

const MINIO_BUCKET = process.env.MINIO_BUCKET || 'chat-media';

async function deleteMediaFromMinio(roomId: string): Promise<void> {
  try {
    const bucketExists = await minio.bucketExists(MINIO_BUCKET);
    if (!bucketExists) return;

    const objectsList: string[] = [];
    const objectsStream = minio.listObjects(MINIO_BUCKET, `${roomId}/`, true);

    for await (const obj of objectsStream) {
      objectsList.push(obj.name);
    }

    if (objectsList.length > 0) {
      await minio.removeObjects(MINIO_BUCKET, objectsList);
      console.log(`Deleted ${objectsList.length} files from MinIO for room ${roomId}`);
    }
  } catch (error) {
    console.error(`Error deleting media from MinIO for room ${roomId}:`, error);
  }
}

async function invalidateRedisSessions(roomId: string): Promise<void> {
  try {
    // Get all session keys for this room
    const participants = await pool.query(
      'SELECT "sessionToken" FROM participants WHERE "roomId" = $1',
      [roomId]
    );

    for (const participant of participants.rows) {
      await redis.del(`session:${participant.sessionToken}`);
    }

    // Get room publicId and delete room key
    const room = await pool.query(
      'SELECT "publicId" FROM chat_rooms WHERE id = $1',
      [roomId]
    );

    if (room.rows[0]) {
      await redis.del(`room:${room.rows[0].publicId}`);
    }

    console.log(`Invalidated Redis sessions for room ${roomId}`);
  } catch (error) {
    console.error(`Error invalidating Redis sessions for room ${roomId}:`, error);
  }
}

async function notifyClients(publicId: string, reason: 'closed' | 'expired'): Promise<void> {
  try {
    // Connect to backend WebSocket to notify clients
    const socket = io(`${BACKEND_URL}/chat`, {
      transports: ['websocket'],
      autoConnect: true,
    });

    socket.emit('worker:room_cleanup', { publicId, reason });
    
    // Disconnect after sending
    setTimeout(() => socket.disconnect(), 1000);
  } catch (error) {
    console.error(`Error notifying clients for room ${publicId}:`, error);
  }
}

async function cleanupExpiredRooms(): Promise<void> {
  console.log(`[${new Date().toISOString()}] Running cleanup...`);

  try {
    // Find expired or closed rooms
    const result = await pool.query(`
      SELECT id, "publicId", status 
      FROM chat_rooms 
      WHERE (status = 'active' AND "expiresAt" <= NOW())
         OR (status = 'closed' AND "closedAt" IS NOT NULL)
    `);

    console.log(`Found ${result.rows.length} rooms to cleanup`);

    for (const room of result.rows) {
      console.log(`Cleaning up room: ${room.publicId} (status: ${room.status})`);

      // 1. Notify connected clients
      const reason = room.status === 'closed' ? 'closed' : 'expired';
      await notifyClients(room.publicId, reason);

      // 2. Delete media from MinIO
      await deleteMediaFromMinio(room.id);

      // 3. Invalidate Redis sessions
      await invalidateRedisSessions(room.id);

      // 4. Update room status to expired if it was active
      if (room.status === 'active') {
        await pool.query(
          'UPDATE chat_rooms SET status = $1 WHERE id = $2',
          ['expired', room.id]
        );
      }

      // 5. Delete all related data (cascade will handle participants, messages, media_files)
      await pool.query('DELETE FROM chat_rooms WHERE id = $1', [room.id]);

      console.log(`Room ${room.publicId} cleaned up successfully`);
    }
  } catch (error) {
    console.error('Cleanup error:', error);
  }
}

async function main(): Promise<void> {
  console.log('Worker started');
  console.log(`Cleanup interval: ${CLEANUP_INTERVAL_MS}ms`);

  // Run initial cleanup
  await cleanupExpiredRooms();

  // Schedule periodic cleanup
  setInterval(cleanupExpiredRooms, CLEANUP_INTERVAL_MS);
}

main().catch(console.error);
