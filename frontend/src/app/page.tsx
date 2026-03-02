'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export default function Home() {
  const router = useRouter()
  const [mode, setMode] = useState<'create' | 'join' | null>(null)
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [roomLink, setRoomLink] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [createdRoom, setCreatedRoom] = useState<{
    publicId: string
    ownerToken: string
    sessionToken: string
  } | null>(null)

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch(`${API_URL}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, nickname: nickname || 'Dono' }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message || 'Erro ao criar sala')
      }

      const data = await res.json()
      setCreatedRoom(data)
      
      // Store credentials
      localStorage.setItem(`room_${data.publicId}`, JSON.stringify({
        ownerToken: data.ownerToken,
        sessionToken: data.sessionToken,
        nickname: nickname || 'Dono',
        isOwner: true,
      }))
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      // Extract publicId from link
      const match = roomLink.match(/\/chat\/([a-z0-9]+)/i) || roomLink.match(/^([a-z0-9]+)$/i)
      if (!match) {
        throw new Error('Link inválido')
      }
      const publicId = match[1]

      const res = await fetch(`${API_URL}/api/rooms/${publicId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, nickname }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message || 'Erro ao entrar na sala')
      }

      const data = await res.json()
      
      // Store credentials
      localStorage.setItem(`room_${publicId}`, JSON.stringify({
        sessionToken: data.sessionToken,
        nickname,
        isOwner: false,
      }))

      router.push(`/chat/${publicId}`)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const goToRoom = () => {
    if (createdRoom) {
      router.push(`/chat/${createdRoom.publicId}`)
    }
  }

  const copyLink = () => {
    if (createdRoom) {
      const link = `${window.location.origin}/chat/${createdRoom.publicId}`
      navigator.clipboard.writeText(link)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <h1 className="text-4xl font-bold text-center mb-2">
          💬 Chat Efêmero
        </h1>
        <p className="text-gray-400 text-center mb-8">
          Conversas privadas que se auto-destroem
        </p>

        {!mode && !createdRoom && (
          <div className="space-y-4">
            <button
              onClick={() => setMode('create')}
              className="w-full py-4 px-6 bg-blue-600 hover:bg-blue-700 rounded-lg font-semibold transition-colors"
            >
              🏠 Criar Nova Sala
            </button>
            <button
              onClick={() => setMode('join')}
              className="w-full py-4 px-6 bg-gray-700 hover:bg-gray-600 rounded-lg font-semibold transition-colors"
            >
              🔗 Entrar em uma Sala
            </button>
          </div>
        )}

        {mode === 'create' && !createdRoom && (
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Seu apelido (dono)</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex: João"
                maxLength={30}
                className="w-full px-4 py-3 bg-gray-800 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Senha da sala *</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 4 caracteres"
                required
                minLength={4}
                className="w-full px-4 py-3 bg-gray-800 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-semibold transition-colors"
            >
              {loading ? 'Criando...' : 'Criar Sala'}
            </button>
            <button
              type="button"
              onClick={() => setMode(null)}
              className="w-full py-2 text-gray-400 hover:text-white transition-colors"
            >
              Voltar
            </button>
          </form>
        )}

        {createdRoom && (
          <div className="space-y-4 bg-gray-800 p-6 rounded-lg">
            <div className="text-center">
              <span className="text-4xl">✅</span>
              <h2 className="text-xl font-bold mt-2">Sala Criada!</h2>
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Link da sala:</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${typeof window !== 'undefined' ? window.location.origin : ''}/chat/${createdRoom.publicId}`}
                  className="flex-1 px-3 py-2 bg-gray-900 rounded border border-gray-700 text-sm"
                />
                <button
                  onClick={copyLink}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded font-medium"
                >
                  Copiar
                </button>
              </div>
            </div>
            <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-3 text-sm">
              <p className="text-yellow-400 font-medium">⚠️ Importante:</p>
              <p className="text-yellow-200 mt-1">
                Compartilhe o link e a senha com quem deseja conversar. 
                A sala será destruída automaticamente após 60 minutos ou quando você encerrar.
              </p>
            </div>
            <button
              onClick={goToRoom}
              className="w-full py-3 bg-green-600 hover:bg-green-700 rounded-lg font-semibold transition-colors"
            >
              Entrar na Sala →
            </button>
          </div>
        )}

        {mode === 'join' && (
          <form onSubmit={handleJoinRoom} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">Link ou código da sala *</label>
              <input
                type="text"
                value={roomLink}
                onChange={(e) => setRoomLink(e.target.value)}
                placeholder="Cole o link ou código aqui"
                required
                className="w-full px-4 py-3 bg-gray-800 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Senha *</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha da sala"
                required
                className="w-full px-4 py-3 bg-gray-800 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Seu apelido *</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Como deseja ser chamado?"
                required
                maxLength={30}
                className="w-full px-4 py-3 bg-gray-800 rounded-lg border border-gray-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-semibold transition-colors"
            >
              {loading ? 'Entrando...' : 'Entrar na Sala'}
            </button>
            <button
              type="button"
              onClick={() => setMode(null)}
              className="w-full py-2 text-gray-400 hover:text-white transition-colors"
            >
              Voltar
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
