import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button } from '../../shared/ui'
import { useBoardColumns } from './useBoardColumns'

type ColumnsBoardProps = {
  boardId: number
}

const PRESET_COLORS = [
  { label: 'Без цвета', value: '' },
  { label: 'Синий', value: '#3b82f6' },
  { label: 'Зелёный', value: '#10b981' },
  { label: 'Янтарный', value: '#f59e0b' },
  { label: 'Красный', value: '#ef4444' },
  { label: 'Фиолетовый', value: '#8b5cf6' },
]

/**
 * Канбан-представление колонок доски с созданием, редактированием, удалением и move left/right.
 */
export function ColumnsBoard({ boardId }: ColumnsBoardProps) {
  const {
    board,
    columns,
    isLoading,
    isSubmitting,
    error,
    addColumn,
    updateColumn,
    removeColumn,
    moveColumn,
  } = useBoardColumns(boardId)

  const [newTitle, setNewTitle] = useState('')
  const [newColor, setNewColor] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editColor, setEditColor] = useState('')

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const ok = await addColumn(newTitle, newColor || null)
    if (ok) {
      setNewTitle('')
      setNewColor('')
    }
  }

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>, columnId: number) => {
    event.preventDefault()
    const ok = await updateColumn(columnId, editTitle, editColor || null)
    if (ok) {
      setEditingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
        Загрузка колонок доски…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {board && (
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{board.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Управляйте колонками и их порядком на доске.
          </p>
        </div>
      )}

      {error && <Alert message={error} />}

      {board && (
        <form
          onSubmit={(event) => {
            void handleCreate(event)
          }}
          className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
        >
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor="new-column-title" className="text-sm font-medium text-slate-700">
              Новая колонка
            </label>
            <input
              id="new-column-title"
              type="text"
              value={newTitle}
              maxLength={100}
              placeholder="Например: В работе"
              onChange={(event) => setNewTitle(event.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="new-column-color" className="text-sm font-medium text-slate-700">
              Цвет
            </label>
            <select
              id="new-column-color"
              value={newColor}
              onChange={(event) => setNewColor(event.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-indigo-500"
            >
              {PRESET_COLORS.map((c) => (
                <option key={c.value || 'none'} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" isLoading={isSubmitting}>
            Добавить колонку
          </Button>
        </form>
      )}

      {board && columns.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          На этой доске пока нет колонок. Добавьте первую колонку выше.
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((column, index) => (
            <div
              key={column.column_id}
              className="flex w-72 shrink-0 flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
              style={
                column.color ? { borderTopWidth: '4px', borderTopColor: column.color } : undefined
              }
            >
              {editingId === column.column_id ? (
                <form
                  onSubmit={(event) => {
                    void handleSaveEdit(event, column.column_id)
                  }}
                  className="flex flex-col gap-2"
                >
                  <input
                    type="text"
                    value={editTitle}
                    maxLength={100}
                    onChange={(event) => setEditTitle(event.target.value)}
                    className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500"
                    autoFocus
                  />
                  <select
                    value={editColor}
                    onChange={(event) => setEditColor(event.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500"
                  >
                    {PRESET_COLORS.map((c) => (
                      <option key={c.value || 'none'} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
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
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{column.title}</h2>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                      #{index + 1}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        title="Переместить влево"
                        disabled={isSubmitting || index === 0}
                        onClick={() => {
                          void moveColumn(column.column_id, 'left')
                        }}
                        className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        title="Переместить вправо"
                        disabled={isSubmitting || index === columns.length - 1}
                        onClick={() => {
                          void moveColumn(column.column_id, 'right')
                        }}
                        className="rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        →
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setEditingId(column.column_id)
                          setEditTitle(column.title)
                          setEditColor(column.color ?? '')
                        }}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          void removeColumn(column.column_id)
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
