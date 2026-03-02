export interface Message {
  id: string
  content: string | null
  messageType: 'text' | 'image' | 'video' | 'system'
  nickname: string
  isOwner: boolean
  createdAt: string
  mediaUrl?: string
  mimeType?: string
}

export interface RoomCredentials {
  ownerToken?: string
  sessionToken: string
  nickname: string
  isOwner: boolean
}
