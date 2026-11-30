import { Link, useParams } from 'react-router'
import { ColumnsBoard } from '../../features/columns'

export function BoardPage() {
  const { boardId } = useParams()
  const numericBoardId = Number(boardId)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link to="/" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          ← К списку досок
        </Link>
      </div>

      <ColumnsBoard boardId={numericBoardId} />
    </div>
  )
}
