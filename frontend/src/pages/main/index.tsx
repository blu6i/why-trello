import { BoardsSection } from '../../features/boards'
import { useAuth } from '../../shared/lib/auth'

export function MainPage() {
  const { user } = useAuth()

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Здравствуйте, {user?.name}</h1>
        <p className="mt-1 text-slate-600">Ваши доски и рабочие пространства.</p>
      </div>

      <BoardsSection />
    </div>
  )
}
