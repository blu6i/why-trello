import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { Alert, Button } from '../../shared/ui'
import { useBoards } from './useBoards'

/**
 * Секция управления досками на главной странице личного кабинета.
 */
export function BoardsSection() {
  const { boards, isLoading, isSubmitting, error, addBoard, renameBoard, removeBoard } = useBoards()
  const [newTitle, setNewTitle] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const ok = await addBoard(newTitle)
    if (ok) {
      setNewTitle('')
    }
  }

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>, boardId: number) => {
    event.preventDefault()
    const ok = await renameBoard(boardId, editTitle)
    if (ok) {
      setEditingId(null)
      setEditTitle('')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(event) => {
          void handleCreate(event)
        }}
        className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
      >
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="new-board-title" className="text-sm font-medium text-slate-700">
            Новая доска
          </label>
          <input
            id="new-board-title"
            type="text"
            value={newTitle}
            maxLength={150}
            placeholder="Например: Проект по вебу"
            onChange={(event) => setNewTitle(event.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />
        </div>
        <Button type="submit" isLoading={isSubmitting}>
          Создать доску
        </Button>
      </form>

      {error && <Alert message={error} />}

      {isLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
          Загрузка досок…
        </div>
      ) : boards.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          У вас пока нет досок. Создайте первую доску выше.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <div
              key={board.board_id}
              className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-300"
            >
              {editingId === board.board_id ? (
                <form
                  onSubmit={(event) => {
                    void handleSaveEdit(event, board.board_id)
                  }}
                  className="flex flex-col gap-2"
                >
                  <input
                    type="text"
                    value={editTitle}
                    maxLength={150}
                    onChange={(event) => setEditTitle(event.target.value)}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <Button type="submit" isLoading={isSubmitting} className="px-3 py-1 text-xs">
                      Сохранить
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1 text-xs"
                    >
                      Отмена
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <Link
                    to={`/boards/${board.board_id}`}
                    className="text-base font-semibold text-slate-900 hover:text-indigo-600"
                  >
                    {board.title}
                  </Link>
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      to={`/boards/${board.board_id}`}
                      className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                    >
                      Открыть колонки →
                    </Link>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setEditingId(board.board_id)
                          setEditTitle(board.title)
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          void removeBoard(board.board_id)
                        }}
                        className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                      >
                        Удалить
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
