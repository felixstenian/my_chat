import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="text-center space-y-4">
        <span className="text-6xl">404</span>
        <h1 className="text-2xl font-bold">Página não encontrada</h1>
        <p className="text-gray-400">A página que você está procurando não existe.</p>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
        >
          Voltar ao Início
        </Link>
      </div>
    </main>
  )
}
