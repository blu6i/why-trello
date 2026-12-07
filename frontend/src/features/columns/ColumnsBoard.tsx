import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Card } from '../../shared/types'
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

const syncStatusText: Record<string, string> = {
  pending: 'Есть несохранённые изменения…',
  syncing: 'Синхронизация с БД…',
  saved: 'Сохранено',
  error: 'Ошибка сохранения',
}

/**
 * Канбан-представление колонок и карточек доски.
 */
export function ColumnsBoard({ boardId }: ColumnsBoardProps) {
  const {
    board,
    columns,
    cards,
    isLoading,
    syncStatus,
    error,
    addColumn,
    updateColumn,
    removeColumn,
    moveColumn,
    addCard,
    updateCard,
    removeCard,
    moveCardVertical,
  } = useBoardColumns(boardId)

  // Состояние форм колонок
  const [newTitle, setNewTitle] = useState('')
  const [newColor, setNewColor] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editColor, setEditColor] = useState('')

  // Состояние форм карточек
  const [showArchived, setShowArchived] = useState(false)
  const [addingCardColId, setAddingCardColId] = useState<number | null>(null)
  const [newCardTitle, setNewCardTitle] = useState('')
  const [newCardContent, setNewCardContent] = useState('')
  const [newCardColor, setNewCardColor] = useState('')

  const [editingCardId, setEditingCardId] = useState<number | null>(null)
  const [editCardTitle, setEditCardTitle] = useState('')
  const [editCardContent, setEditCardContent] = useState('')
  const [editCardColor, setEditCardColor] = useState('')
  const [editCardColumnId, setEditCardColumnId] = useState<number>(0)

  const handleCreateColumn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (addColumn(newTitle, newColor || null)) {
      setNewTitle('')
      setNewColor('')
    }
  }

  const handleSaveColumnEdit = (event: FormEvent<HTMLFormElement>, columnId: number) => {
    event.preventDefault()
    if (updateColumn(columnId, editTitle, editColor || null)) {
      setEditingId(null)
    }
  }

  const handleCreateCard = (event: FormEvent<HTMLFormElement>, columnId: number) => {
    event.preventDefault()
    if (addCard(columnId, newCardTitle, newCardContent, newCardColor || null)) {
      setNewCardTitle('')
      setNewCardContent('')
      setNewCardColor('')
      setAddingCardColId(null)
    }
  }

  const startEditingCard = (card: Card) => {
    setEditingCardId(card.card_id)
    setEditCardTitle(card.title)
    setEditCardContent(card.content ?? '')
    setEditCardColor(card.color ?? '')
    setEditCardColumnId(card.column_id)
  }

  const handleSaveCardEdit = (event: FormEvent<HTMLFormElement>, cardId: number) => {
    event.preventDefault()
    if (
      updateCard(cardId, {
        columnId: editCardColumnId,
        title: editCardTitle,
        content: editCardContent,
        color: editCardColor || null,
      })
    ) {
      setEditingCardId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">
        Загрузка доски…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {board && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{board.title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              Управляйте колонками, карточками и их порядком на доске.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
                className="rounded border-slate-300"
              />
              Показать архив
            </label>
            {syncStatus !== 'idle' && (
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
                {syncStatusText[syncStatus]}
              </span>
            )}
          </div>
        </div>
      )}

      {error && <Alert message={error} />}

      {board && (
        <form
          onSubmit={handleCreateColumn}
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
          <Button type="submit">Добавить колонку</Button>
        </form>
      )}

      {board && columns.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          На этой доске пока нет колонок. Добавьте первую колонку выше.
        </div>
      ) : (
        <div className="flex items-start gap-4 overflow-x-auto pb-4">
          {columns.map((column, index) => {
            const colCards = cards
              .filter(
                (card) =>
                  card.column_id === column.column_id && (showArchived || !card.is_archived),
              )
              .sort((a, b) => a.sort_index - b.sort_index || a.card_id - b.card_id)

            return (
              <div
                key={column.column_id}
                className="flex w-80 shrink-0 flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 shadow-sm"
                style={
                  column.color ? { borderTopWidth: '4px', borderTopColor: column.color } : undefined
                }
              >
                {editingId === column.column_id ? (
                  <form
                    onSubmit={(event) => handleSaveColumnEdit(event, column.column_id)}
                    className="flex flex-col gap-2 rounded bg-white p-2"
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
                      <Button type="submit" className="px-3 py-1 text-xs">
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
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{column.title}</h2>
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-600">
                        {colCards.length}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          title="Переместить колонку влево"
                          disabled={index === 0}
                          onClick={() => moveColumn(column.column_id, 'left')}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          title="Переместить колонку вправо"
                          disabled={index === columns.length - 1}
                          onClick={() => moveColumn(column.column_id, 'right')}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          →
                        </button>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(column.column_id)
                            setEditTitle(column.title)
                            setEditColor(column.color ?? '')
                          }}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          Изменить
                        </button>
                        <button
                          type="button"
                          onClick={() => removeColumn(column.column_id)}
                          className="text-xs font-medium text-red-600 hover:text-red-700"
                        >
                          Удалить
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Список карточек колонки */}
                <div className="flex flex-col gap-2">
                  {colCards.map((card, cardIdx) => (
                    <div
                      key={card.card_id}
                      className={`flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-3 shadow-xs ${
                        card.is_archived ? 'opacity-60' : ''
                      }`}
                      style={
                        card.color
                          ? { borderLeftWidth: '4px', borderLeftColor: card.color }
                          : undefined
                      }
                    >
                      {editingCardId === card.card_id ? (
                        <form
                          onSubmit={(event) => handleSaveCardEdit(event, card.card_id)}
                          className="flex flex-col gap-2"
                        >
                          <input
                            type="text"
                            value={editCardTitle}
                            maxLength={255}
                            placeholder="Название карточки"
                            onChange={(event) => setEditCardTitle(event.target.value)}
                            className="rounded border border-slate-300 px-2 py-1 text-sm outline-none focus:border-indigo-500"
                            autoFocus
                          />
                          <textarea
                            value={editCardContent}
                            rows={2}
                            placeholder="Описание (необязательно)"
                            onChange={(event) => setEditCardContent(event.target.value)}
                            className="rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-indigo-500"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={editCardColumnId}
                              onChange={(event) => setEditCardColumnId(Number(event.target.value))}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                            >
                              {columns.map((c) => (
                                <option key={c.column_id} value={c.column_id}>
                                  {c.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editCardColor}
                              onChange={(event) => setEditCardColor(event.target.value)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                            >
                              {PRESET_COLORS.map((c) => (
                                <option key={c.value || 'none'} value={c.value}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex gap-2">
                            <Button type="submit" className="px-2.5 py-1 text-xs">
                              Сохранить
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() => setEditingCardId(null)}
                              className="px-2.5 py-1 text-xs"
                            >
                              Отмена
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900">{card.title}</span>
                            {card.is_archived && (
                              <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                Архив
                              </span>
                            )}
                          </div>

                          {card.content && (
                            <p className="text-xs whitespace-pre-wrap text-slate-600">
                              {card.content}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-1 border-t border-slate-100 pt-2">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                title="Поднять карточку"
                                disabled={cardIdx === 0}
                                onClick={() =>
                                  moveCardVertical(
                                    column.column_id,
                                    card.card_id,
                                    'up',
                                    showArchived,
                                  )
                                }
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                title="Опустить карточку"
                                disabled={cardIdx === colCards.length - 1}
                                onClick={() =>
                                  moveCardVertical(
                                    column.column_id,
                                    card.card_id,
                                    'down',
                                    showArchived,
                                  )
                                }
                                className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                ↓
                              </button>
                            </div>

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => startEditingCard(card)}
                                className="text-[11px] font-medium text-slate-600 hover:text-slate-900"
                              >
                                Изм.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCard(card.card_id, { isArchived: !card.is_archived })
                                }
                                className="text-[11px] font-medium text-amber-600 hover:text-amber-700"
                              >
                                {card.is_archived ? 'Вернуть' : 'Архив'}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeCard(card.card_id)}
                                className="text-[11px] font-medium text-red-600 hover:text-red-700"
                              >
                                Уд.
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                {/* Форма добавления карточки в колонку */}
                {addingCardColId === column.column_id ? (
                  <form
                    onSubmit={(event) => handleCreateCard(event, column.column_id)}
                    className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white p-2.5"
                  >
                    <input
                      type="text"
                      value={newCardTitle}
                      maxLength={255}
                      placeholder="Название карточки"
                      onChange={(event) => setNewCardTitle(event.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500"
                      autoFocus
                    />
                    <textarea
                      value={newCardContent}
                      rows={2}
                      placeholder="Описание (необязательно)"
                      onChange={(event) => setNewCardContent(event.target.value)}
                      className="rounded border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
                    />
                    <select
                      value={newCardColor}
                      onChange={(event) => setNewCardColor(event.target.value)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                    >
                      {PRESET_COLORS.map((c) => (
                        <option key={c.value || 'none'} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <Button type="submit" className="px-3 py-1 text-xs">
                        Добавить
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setAddingCardColId(null)
                          setNewCardTitle('')
                          setNewCardContent('')
                          setNewCardColor('')
                        }}
                        className="px-3 py-1 text-xs"
                      >
                        Отмена
                      </Button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCardColId(column.column_id)
                      setNewCardTitle('')
                      setNewCardContent('')
                      setNewCardColor('')
                    }}
                    className="rounded-md border border-dashed border-slate-300 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-white hover:text-indigo-600"
                  >
                    + Добавить карточку
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
