# 💬 Chat Efêmero - Aplicação de Chat Privado com Auto-Destruição

Aplicação web completa de **chat privado efêmero** com mensagens em tempo real, suporte a mídia (imagens e vídeos) e auto-destruição automática de todos os dados.

## 📋 Visão Geral

O Chat Efêmero permite criar salas de chat privadas temporárias onde:

- **Dono cria a sala** com senha e recebe um link para compartilhar
- **Visitantes entram** usando o link + senha + apelido
- **Mensagens em tempo real** via WebSocket (texto, imagens, vídeos)
- **Auto-destruição**: todos os dados são apagados automaticamente após 60 minutos OU quando o dono encerra a sala

### 🔒 Segurança

- Senhas armazenadas com hash bcrypt
- Sessões via tokens únicos
- Rate limiting em endpoints sensíveis
- Validação de MIME type real em uploads
- Sanitização contra XSS
- TTL dupla camada: Redis + Worker cleanup

## 🏗️ Arquitetura

```
┌─────────────────────────────────────────────────────────────────┐
│                        Docker Compose                            │
├──────────────┬──────────────┬──────────────┬──────────────────────┤
│   Frontend   │   Backend    │    Worker    │     Infra           │
│  (Next.js)   │  (NestJS)    │   (Node.js)  │                     │
│  Port: 3000  │  Port: 4000  │              │ PostgreSQL (5432)   │
│              │  + WebSocket │              │ Redis (6379)        │
│              │   (Socket.io)│              │ MinIO (9000/9001)   │
└──────────────┴──────────────┴──────────────┴──────────────────────┘
```

### Stack Tecnológica

| Componente | Tecnologia |
|------------|------------|
| Frontend | Next.js 14 + React + Tailwind CSS |
| Backend API | NestJS + TypeORM + Socket.io |
| Database | PostgreSQL 15 |
| Cache/Sessions | Redis 7 |
| Storage | MinIO (S3 compatível) |
| Worker | Node.js (processo separado) |
| Container | Docker + Docker Compose |

## 🚀 Setup Local

### Pré-requisitos

- Docker e Docker Compose instalados
- Git

### Executando a aplicação

```bash
# 1. Clone o repositório
git clone https://github.com/felixstenian/my_chat.git
cd my_chat

# 2. Copie o arquivo de ambiente (opcional, usa defaults)
cp .env.example .env

# 3. Inicie todos os serviços
docker compose up --build

# 4. Acesse a aplicação
# Frontend: http://localhost:3000
# API: http://localhost:4000
# MinIO Console: http://localhost:9001 (minioadmin/minioadmin)
```

### Para testes com TTL curto

Edite o `.env` para testar a expiração automática rapidamente:

```env
ROOM_TTL_MINUTES=2
CLEANUP_INTERVAL_MS=30000
```

## 🔧 Variáveis de Ambiente

| Variável | Descrição | Default |
|----------|-----------|---------|
| `DB_HOST` | Host do PostgreSQL | postgres |
| `DB_PORT` | Porta do PostgreSQL | 5432 |
| `DB_USER` | Usuário do banco | chat |
| `DB_PASSWORD` | Senha do banco | chat123 |
| `DB_NAME` | Nome do banco | ephemeral_chat |
| `REDIS_HOST` | Host do Redis | redis |
| `REDIS_PORT` | Porta do Redis | 6379 |
| `MINIO_ENDPOINT` | Host do MinIO | minio |
| `MINIO_PORT` | Porta do MinIO | 9000 |
| `MINIO_ACCESS_KEY` | Chave de acesso MinIO | minioadmin |
| `MINIO_SECRET_KEY` | Chave secreta MinIO | minioadmin |
| `MINIO_BUCKET` | Nome do bucket | chat-media |
| `MINIO_PUBLIC_URL` | URL pública do MinIO (acessível pelo browser) | http://localhost:9000 |
| `ROOM_TTL_MINUTES` | Tempo de vida da sala (minutos) | 60 |
| `CLEANUP_INTERVAL_MS` | Intervalo do worker (ms) | 60000 |
| `NEXT_PUBLIC_API_URL` | URL da API para frontend | http://localhost:4000 |

## 📡 API Endpoints

### Rooms

| Método | Endpoint | Descrição | Auth |
|--------|----------|-----------|------|
| POST | `/api/rooms` | Criar sala | - |
| POST | `/api/rooms/:publicId/join` | Entrar na sala | - |
| POST | `/api/rooms/:publicId/close` | Encerrar sala | Owner Token |
| GET | `/api/rooms/:publicId/status` | Status e tempo restante | - |

### Media

| Método | Endpoint | Descrição | Auth |
|--------|----------|-----------|------|
| POST | `/api/rooms/:publicId/media` | Upload de mídia | Session Token |
| GET | `/api/rooms/:publicId/media/:mediaId` | URL do arquivo | Session Token |

### WebSocket Events (namespace: `/chat`)

| Evento | Direção | Descrição |
|--------|---------|-----------|
| `join:room` | Client → Server | Entrar na sala (sessionToken, publicId) |
| `room:joined` | Server → Client | Confirmação + mensagens existentes |
| `message:send` | Client → Server | Enviar mensagem de texto |
| `message:new` | Server → Clients | Nova mensagem para todos |
| `media:sent` | Client → Server | Notificar envio de mídia |
| `participant:joined` | Server → Clients | Novo participante |
| `room:closed` | Server → Clients | Sala encerrada pelo dono |
| `room:expired` | Server → Clients | Sala expirou automaticamente |

## 📊 Modelo de Dados

### chat_rooms
| Campo | Tipo | Descrição |
|-------|------|-----------|
| id | UUID | PK |
| publicId | VARCHAR | ID público único (8 chars) |
| passwordHash | VARCHAR | Hash bcrypt da senha |
| ownerToken | UUID | Token do dono |
| status | ENUM | active, closed, expired |
| createdAt | TIMESTAMP | Data de criação |
| expiresAt | TIMESTAMP | Data de expiração |
| closedAt | TIMESTAMP | Data de encerramento (nullable) |

### participants
| Campo | Tipo | Descrição |
|-------|------|-----------|
| id | UUID | PK |
| roomId | UUID | FK → chat_rooms |
| nickname | VARCHAR | Apelido |
| sessionToken | UUID | Token de sessão único |
| isOwner | BOOLEAN | Se é o dono |
| joinedAt | TIMESTAMP | Data de entrada |
| lastActivity | TIMESTAMP | Última atividade |

### messages
| Campo | Tipo | Descrição |
|-------|------|-----------|
| id | UUID | PK |
| roomId | UUID | FK → chat_rooms |
| senderId | UUID | FK → participants (nullable) |
| messageType | ENUM | text, image, video, system |
| content | TEXT | Conteúdo da mensagem |
| mediaId | UUID | FK → media_files (nullable) |
| createdAt | TIMESTAMP | Data de criação |

### media_files
| Campo | Tipo | Descrição |
|-------|------|-----------|
| id | UUID | PK |
| roomId | UUID | FK → chat_rooms |
| storagePath | VARCHAR | Caminho no MinIO |
| mimeType | VARCHAR | Tipo MIME |
| fileSize | BIGINT | Tamanho em bytes |
| expiresAt | TIMESTAMP | Data de expiração |
| uploadedAt | TIMESTAMP | Data de upload |

## ✅ Checklist de Testes Manuais

Após iniciar com `docker compose up --build`:

- [ ] **1. Criar sala** → Acessar http://localhost:3000 → Criar Nova Sala → Informar senha → Obter link
- [ ] **2. Entrar com 2 navegadores** → Abrir o link em outro navegador/aba anônima → Informar senha e apelido
- [ ] **3. Enviar texto** → Enviar mensagens de ambos os lados → Verificar tempo real
- [ ] **4. Enviar imagem** → Clicar no 📎 → Selecionar JPG/PNG → Ver inline no chat
- [ ] **5. Enviar vídeo** → Clicar no 📎 → Selecionar MP4/WebM → Reproduzir inline
- [ ] **6. Encerrar sala** → Dono clica em "Encerrar" → Todos são desconectados
- [ ] **7. Testar expiração** → Configurar `ROOM_TTL_MINUTES=2` → Aguardar expiração automática
- [ ] **8. Verificar cleanup** → Após delete, tentar acessar sala deve falhar (404)

### Verificando cleanup completo

```bash
# Verificar se dados foram removidos do PostgreSQL
docker exec -it chat_postgres psql -U chat -d ephemeral_chat -c "SELECT * FROM chat_rooms;"

# Verificar arquivos no MinIO (deve estar vazio após cleanup)
# Acessar http://localhost:9001 → Login: minioadmin/minioadmin → Bucket: chat-media
```

## 🔄 Fluxo de Auto-Destruição

1. **TTL no Redis**: Sessões e rooms têm TTL automático
2. **Worker periódico**: A cada 1 minuto verifica salas expiradas
3. **Cleanup completo**:
   - Notifica clientes conectados via WebSocket
   - Remove arquivos do MinIO
   - Invalida sessões no Redis
   - Deleta registros do PostgreSQL (cascade)

## 📁 Estrutura do Projeto

```
my_chat/
├── frontend/               # Next.js + Tailwind
│   ├── src/
│   │   ├── app/           # Pages (App Router)
│   │   ├── components/    # React components
│   │   ├── hooks/         # Custom hooks (useSocket)
│   │   └── types/         # TypeScript types
│   ├── Dockerfile
│   └── package.json
│
├── backend/               # NestJS API + WebSocket
│   ├── src/
│   │   ├── rooms/        # Room management
│   │   ├── messages/     # Message handling
│   │   ├── media/        # File upload/MinIO
│   │   ├── auth/         # Authentication
│   │   ├── websocket/    # Socket.io gateway
│   │   ├── config/       # DB, Redis, MinIO config
│   │   └── migrations/   # TypeORM migrations
│   ├── Dockerfile
│   └── package.json
│
├── worker/               # Cleanup worker
│   ├── src/
│   │   └── index.ts     # Cleanup logic
│   ├── Dockerfile
│   └── package.json
│
├── docker/
│   └── init-db.sql      # Database initialization
│
├── docker-compose.yml    # All services
├── .env.example          # Environment template
└── README.md             # This file
```

## 🛠️ Desenvolvimento

### Rodando serviços individualmente

```bash
# Backend (desenvolvimento)
cd backend
npm install
npm run start:dev

# Frontend (desenvolvimento)
cd frontend
npm install
npm run dev

# Worker (desenvolvimento)
cd worker
npm install
npm run start:dev
```

### Logs

```bash
# Ver logs de todos os serviços
docker compose logs -f

# Ver logs de um serviço específico
docker compose logs -f backend
docker compose logs -f worker
```

## 📝 Decisões Técnicas

1. **Next.js App Router**: Melhor performance com Server Components
2. **NestJS modular**: Separação clara de responsabilidades
3. **Socket.io**: Suporte robusto a WebSocket com fallback
4. **MinIO**: Storage S3-compatível, fácil de rodar localmente
5. **Redis TTL + Worker**: Dupla camada para garantir cleanup
6. **TypeORM**: ORM maduro com bom suporte a PostgreSQL
7. **bcrypt**: Hash de senha padrão da indústria
8. **UUID v4**: IDs únicos sem colisão

## 📄 Licença

MIT

---

Desenvolvido com ❤️ para conversas que desaparecem.
