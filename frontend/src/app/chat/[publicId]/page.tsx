'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useSocket } from '@/hooks/useSocket'
import { RoomCredentials, Message } from '@/types'
import { format, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export default function ChatPage() {
  const params = useParams()
  const router = useRouter()
  const publicId = params.publicId as string
  
  const [credentials, setCredentials] = useState<RoomCredentials | null>(null)
  const [inputMessage, setInputMessage] = useState('')
  const [uploading, setUploading] = useState(false)
  const [timeRemaining, setTimeRemaining] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const {
    connected,
    messages,
    expiresAt,
    isOwner,
    nickname,
    error,
    roomClosed,
    sendMessage,
    notifyMediaSent,
  } = useSocket(publicId, credentials)

  useEffect(() => {
    const stored = localStorage.getItem(`room_${publicId}`)
    if (stored) {
      setCredentials(JSON.parse(stored))
    } else {
      router.push('/')
    }
  }, [publicId, router])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (!expiresAt) return

    const updateTimer = () => {
      const now = new Date()
      const diff = expiresAt.getTime() - now.getTime()
      
      if (diff <= 0) {
        setTimeRemaining('Expirado')
        return
      }

      const minutes = Math.floor(diff / 60000)
      const seconds = Math.floor((diff % 60000) / 1000)
      setTimeRemaining(`${minutes}:${seconds.toString().padStart(2, '0')}`)
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)

    return () => clearInterval(interval)
  }, [expiresAt])

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (inputMessage.trim()) {
      sendMessage(inputMessage.trim())
      setInputMessage('')
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !credentials) return

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`${API_URL}/api/rooms/${publicId}/media`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.sessionToken}`,
        },
        body: formData,
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message || 'Erro no upload')
      }

      const data = await res.json()
      notifyMediaSent(data)
    } catch (err: any) {
      alert(err.message || 'Erro ao enviar arquivo')
    } finally {
      setUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleCloseRoom = async () => {
    if (!credentials?.ownerToken) return
    
    if (!confirm('Tem certeza que deseja encerrar o chat? Todos os dados serão apagados.')) {
      return
    }

    try {
      const res = await fetch(`${API_URL}/api/rooms/${publicId}/close`, {
        method: 'POST',
        headers: {
          'x-owner-token': credentials.ownerToken,
        },
      })

      if (!res.ok) {
        throw new Error('Erro ao encerrar sala')
      }

      localStorage.removeItem(`room_${publicId}`)
      router.push('/')
    } catch (err: any) {
      alert(err.message)
    }
  }

  const handleLeave = () => {
    localStorage.removeItem(`room_${publicId}`)
    router.push('/')
  }

  if (roomClosed || error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center p-4">
        <div className="text-center space-y-4">
          <span className="text-6xl">🔒</span>
          <h1 className="text-2xl font-bold">Chat Encerrado</h1>
          <p className="text-gray-400">{error || 'Este chat não está mais disponível.'}</p>
          <p className="text-gray-500 text-sm">Todas as mensagens e arquivos foram apagados.</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
          >
            Voltar ao Início
          </button>
        </div>
      </main>
    )
  }

  if (!connected) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center p-4">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto"></div>
          <p className="text-gray-400">Conectando ao chat...</p>
        </div>
      </main>
    )
  }

  return (
    <main className="flex flex-col h-screen max-h-screen">
      {/* Header */}
      <header className="bg-gray-800 border-b border-gray-700 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={handleLeave}
            className="text-gray-400 hover:text-white"
          >
            ←
          </button>
          <div>
            <h1 className="font-semibold">Chat Efêmero</h1>
            <p className="text-xs text-gray-400">
              {isOwner ? '👑 Dono' : ''} {nickname}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs text-gray-400">Expira em</p>
            <p className={`font-mono font-bold ${timeRemaining === 'Expirado' ? 'text-red-400' : 'text-yellow-400'}`}>
              ⏱ {timeRemaining}
            </p>
          </div>
          {isOwner && (
            <button
              onClick={handleCloseRoom}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-sm font-medium"
            >
              Encerrar
            </button>
          )}
        </div>
      </header>

      {/* Warning banner */}
      <div className="bg-yellow-900/30 border-b border-yellow-700/50 px-4 py-2 text-center text-sm text-yellow-300">
        ⚠️ Este chat será apagado automaticamente. Nada será salvo.
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} isOwn={msg.nickname === nickname} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="bg-gray-800 border-t border-gray-700 p-4">
        <form onSubmit={handleSendMessage} className="flex gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="p-3 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg"
            title="Enviar imagem ou vídeo"
          >
            {uploading ? '⏳' : '📎'}
          </button>
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Digite sua mensagem..."
            className="flex-1 px-4 py-3 bg-gray-700 rounded-lg border border-gray-600 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputMessage.trim()}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg font-medium"
          >
            Enviar
          </button>
        </form>
      </div>
    </main>
  )
}

function MessageBubble({ message, isOwn }: { message: Message; isOwn: boolean }) {
  const isSystem = message.messageType === 'system'

  if (isSystem) {
    return (
      <div className="text-center text-gray-500 text-sm py-1">
        {message.content}
      </div>
    )
  }

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-2 ${
          isOwn ? 'bg-blue-600' : 'bg-gray-700'
        }`}
      >
        {!isOwn && (
          <p className="text-xs text-gray-400 mb-1">
            {message.isOwner ? '👑 ' : ''}{message.nickname}
          </p>
        )}
        
        {message.messageType === 'text' && (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        )}
        
        {message.messageType === 'image' && message.mediaUrl && (
          <img
            src={message.mediaUrl}
            alt="Imagem"
            className="max-w-full rounded-lg cursor-pointer"
            onClick={() => window.open(message.mediaUrl, '_blank')}
          />
        )}
        
        {message.messageType === 'video' && message.mediaUrl && (
          <video
            src={message.mediaUrl}
            controls
            className="max-w-full rounded-lg"
            style={{ maxHeight: '300px' }}
          />
        )}
        
        <p className="text-xs text-gray-400 mt-1 text-right">
          {format(new Date(message.createdAt), 'HH:mm')}
        </p>
      </div>
    </div>
  )
}
