import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1709389200000 implements MigrationInterface {
  name = 'InitialSchema1709389200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types
    await queryRunner.query(`CREATE TYPE "room_status_enum" AS ENUM('active', 'closed', 'expired')`);
    await queryRunner.query(`CREATE TYPE "message_type_enum" AS ENUM('text', 'image', 'video', 'system')`);

    // Create chat_rooms table
    await queryRunner.query(`
      CREATE TABLE "chat_rooms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "publicId" character varying NOT NULL,
        "passwordHash" character varying NOT NULL,
        "ownerToken" character varying NOT NULL,
        "status" "room_status_enum" NOT NULL DEFAULT 'active',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "expiresAt" TIMESTAMP NOT NULL,
        "closedAt" TIMESTAMP,
        CONSTRAINT "UQ_chat_rooms_publicId" UNIQUE ("publicId"),
        CONSTRAINT "PK_chat_rooms" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_chat_rooms_publicId" ON "chat_rooms" ("publicId")`);
    await queryRunner.query(`CREATE INDEX "IDX_chat_rooms_expiresAt" ON "chat_rooms" ("expiresAt")`);
    await queryRunner.query(`CREATE INDEX "IDX_chat_rooms_status" ON "chat_rooms" ("status")`);

    // Create participants table
    await queryRunner.query(`
      CREATE TABLE "participants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "nickname" character varying NOT NULL,
        "sessionToken" character varying NOT NULL,
        "isOwner" boolean NOT NULL DEFAULT false,
        "joinedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "lastActivity" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_participants_sessionToken" UNIQUE ("sessionToken"),
        CONSTRAINT "PK_participants" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_participants_roomId" ON "participants" ("roomId")`);
    await queryRunner.query(`CREATE INDEX "IDX_participants_sessionToken" ON "participants" ("sessionToken")`);

    // Create media_files table
    await queryRunner.query(`
      CREATE TABLE "media_files" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "storagePath" character varying NOT NULL,
        "mimeType" character varying NOT NULL,
        "fileSize" bigint NOT NULL,
        "expiresAt" TIMESTAMP NOT NULL,
        "uploadedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_media_files" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_media_files_roomId" ON "media_files" ("roomId")`);

    // Create messages table
    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "roomId" uuid NOT NULL,
        "senderId" uuid,
        "messageType" "message_type_enum" NOT NULL DEFAULT 'text',
        "content" text,
        "mediaId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_messages" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_messages_roomId" ON "messages" ("roomId")`);

    // Add foreign keys
    await queryRunner.query(`
      ALTER TABLE "participants" 
      ADD CONSTRAINT "FK_participants_room" 
      FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      ALTER TABLE "media_files" 
      ADD CONSTRAINT "FK_media_files_room" 
      FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      ALTER TABLE "messages" 
      ADD CONSTRAINT "FK_messages_room" 
      FOREIGN KEY ("roomId") REFERENCES "chat_rooms"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      ALTER TABLE "messages" 
      ADD CONSTRAINT "FK_messages_sender" 
      FOREIGN KEY ("senderId") REFERENCES "participants"("id") ON DELETE SET NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "messages" 
      ADD CONSTRAINT "FK_messages_media" 
      FOREIGN KEY ("mediaId") REFERENCES "media_files"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "messages"`);
    await queryRunner.query(`DROP TABLE "media_files"`);
    await queryRunner.query(`DROP TABLE "participants"`);
    await queryRunner.query(`DROP TABLE "chat_rooms"`);
    await queryRunner.query(`DROP TYPE "message_type_enum"`);
    await queryRunner.query(`DROP TYPE "room_status_enum"`);
  }
}
