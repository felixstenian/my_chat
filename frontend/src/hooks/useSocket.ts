'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { Message, RoomCredentials } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export function useSocket(publicId: string, credentials: RoomCredentials | null) {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [expiresAt, setExpiresAt] = useState<Date | null>(null)
  const [isOwner, setIsOwner] = useState(false)
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [roomClosed, setRoomClosed] = useState(false)

  useEffect(() => {
    if (!credentials) return

    const socket = io(`${API_URL}/chat`, {
      transports: ['websocket'],
      autoConnect: true,
    })

    socketRef.current = socket

    socket.on('connect', () => {
      console.log('Socket connected')
      socket.emit('join:room', {
        sessionToken: credentials.sessionToken,
        publicId,
      })
    })

    socket.on('room:joined', (data) => {
      console.log('Room joined', data)
      setConnected(true)
      setIsOwner(data.isOwner)
      setNickname(data.nickname)
      setMessages(data.messages || [])
      setExpiresAt(new Date(data.expiresAt))
    })

    socket.on('message:new', (message: Message) => {
      setMessages((prev) => [...prev, message])
    })

    socket.on('participant:joined', (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `system-${Date.now()}`,
          content: `${data.nickname} entrou na sala`,
          messageType: 'system',
          nickname: 'Sistema',
          isOwner: false,
          createdAt: new Date().toISOString(),
        },
      ])
    })

    socket.on('room:closed', (data) => {
      setRoomClosed(true)
      setError(data.message || 'O chat foi encerrado pelo dono')
    })

    socket.on('room:expired', (data) => {
      setRoomClosed(true)
      setError(data.message || 'O chat expirou')
    })

    socket.on('error', (data) => {
      setError(data.message)
    })

    socket.on('disconnect', () => {
      setConnected(false)
    })

    return () => {
      socket.disconnect()
    }
  }, [publicId, credentials])

  const sendMessage = useCallback((content: string) => {
    if (socketRef.current && connected) {
      socketRef.current.emit('message:send', { content })
    }
  }, [connected])

  const notifyMediaSent = useCallback((data: {
    mediaId: string
    messageId: string
    mediaUrl: string
    mimeType: string
  }) => {
    if (socketRef.current && connected) {
      socketRef.current.emit('media:sent', data)
    }
  }, [connected])

  return {
    connected,
    messages,
    expiresAt,
    isOwner,
    nickname,
    error,
    roomClosed,
    sendMessage,
    notifyMediaSent,
  }
}
