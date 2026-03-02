-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create enum types
DO $$ BEGIN
    CREATE TYPE room_status_enum AS ENUM('active', 'closed', 'expired');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE message_type_enum AS ENUM('text', 'image', 'video', 'system');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create chat_rooms table
CREATE TABLE IF NOT EXISTS chat_rooms (
    id uuid NOT NULL DEFAULT uuid_generate_v4(),
    "publicId" character varying NOT NULL,
    "passwordHash" character varying NOT NULL,
    "ownerToken" character varying NOT NULL,
    status room_status_enum NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    "expiresAt" TIMESTAMP NOT NULL,
    "closedAt" TIMESTAMP,
    CONSTRAINT "UQ_chat_rooms_publicId" UNIQUE ("publicId"),
    CONSTRAINT "PK_chat_rooms" PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS "IDX_chat_rooms_publicId" ON chat_rooms ("publicId");
CREATE INDEX IF NOT EXISTS "IDX_chat_rooms_expiresAt" ON chat_rooms ("expiresAt");
CREATE INDEX IF NOT EXISTS "IDX_chat_rooms_status" ON chat_rooms (status);

-- Create participants table
CREATE TABLE IF NOT EXISTS participants (
    id uuid NOT NULL DEFAULT uuid_generate_v4(),
    "roomId" uuid NOT NULL,
    nickname character varying NOT NULL,
    "sessionToken" character varying NOT NULL,
    "isOwner" boolean NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP NOT NULL DEFAULT now(),
    "lastActivity" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "UQ_participants_sessionToken" UNIQUE ("sessionToken"),
    CONSTRAINT "PK_participants" PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS "IDX_participants_roomId" ON participants ("roomId");
CREATE INDEX IF NOT EXISTS "IDX_participants_sessionToken" ON participants ("sessionToken");

-- Create media_files table
CREATE TABLE IF NOT EXISTS media_files (
    id uuid NOT NULL DEFAULT uuid_generate_v4(),
    "roomId" uuid NOT NULL,
    "storagePath" character varying NOT NULL,
    "mimeType" character varying NOT NULL,
    "fileSize" bigint NOT NULL,
    "expiresAt" TIMESTAMP NOT NULL,
    "uploadedAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_media_files" PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS "IDX_media_files_roomId" ON media_files ("roomId");

-- Create messages table
CREATE TABLE IF NOT EXISTS messages (
    id uuid NOT NULL DEFAULT uuid_generate_v4(),
    "roomId" uuid NOT NULL,
    "senderId" uuid,
    "messageType" message_type_enum NOT NULL DEFAULT 'text',
    content text,
    "mediaId" uuid,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    CONSTRAINT "PK_messages" PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS "IDX_messages_roomId" ON messages ("roomId");

-- Add foreign keys
ALTER TABLE participants 
    DROP CONSTRAINT IF EXISTS "FK_participants_room",
    ADD CONSTRAINT "FK_participants_room" 
    FOREIGN KEY ("roomId") REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE media_files 
    DROP CONSTRAINT IF EXISTS "FK_media_files_room",
    ADD CONSTRAINT "FK_media_files_room" 
    FOREIGN KEY ("roomId") REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE messages 
    DROP CONSTRAINT IF EXISTS "FK_messages_room",
    ADD CONSTRAINT "FK_messages_room" 
    FOREIGN KEY ("roomId") REFERENCES chat_rooms(id) ON DELETE CASCADE;

ALTER TABLE messages 
    DROP CONSTRAINT IF EXISTS "FK_messages_sender",
    ADD CONSTRAINT "FK_messages_sender" 
    FOREIGN KEY ("senderId") REFERENCES participants(id) ON DELETE SET NULL;

ALTER TABLE messages 
    DROP CONSTRAINT IF EXISTS "FK_messages_media",
    ADD CONSTRAINT "FK_messages_media" 
    FOREIGN KEY ("mediaId") REFERENCES media_files(id) ON DELETE SET NULL;
