import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  createBoardColumn,
  createCard,
  deleteBoardColumn,
  deleteCard,
  editBoardColumn,
  editCard,
  formatRequestError,
  getBoardCards,
  getBoardColumns,
  moveBoardColumn,
  orderColumnCards,
} from '../../shared/lib/api'
import type { Board, BoardColumn, Card } from '../../shared/types'

const SYNC_INTERVAL_MS = 2000
const POLL_INTERVAL_MS = 10000

type SyncStatus = 'idle' | 'pending' | 'syncing' | 'saved' | 'error'

type BoardMutation =
  | { type: 'createColumn'; tempId: number; title: string; color: string | null }
  | { type: 'editColumn'; columnId: number; title: string; color: string | null }
  | { type: 'deleteColumn'; columnId: number }
  | { type: 'moveColumn'; columnId: number; direction: 'left' | 'right' }
  | {
      type: 'createCard'
      tempId: number
      columnId: number
      title: string
      content: string | null
      color: string | null
      sortIndex: number
    }
  | {
      type: 'editCard'
      cardId: number
      columnId: number
      title: string
      content: string | null
      color: string | null
      sortIndex: number
      isArchived: boolean
    }
  | { type: 'deleteCard'; cardId: number }
  | {
      type: 'orderCards'
      columnId: number
      orderedCardIds: Array<{ id: number; sortIndex: number }>
    }

/**
 * Хук управления колонками и карточками доски с оптимистичным UI и фоновой синхронизацией.
 */
export function useBoardColumns(boardId: number) {
  const isValidBoardId = Number.isInteger(boardId) && boardId > 0
  const [board, setBoard] = useState<Board | null>(null)
  const [columns, setColumns] = useState<BoardColumn[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [isLoading, setIsLoading] = useState(isValidBoardId)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [error, setError] = useState(isValidBoardId ? '' : 'Некорректный идентификатор доски')

  const queueRef = useRef<BoardMutation[]>([])
  const isFlushingRef = useRef(false)
  const columnIdMapRef = useRef<Map<number, number>>(new Map())
  const cardIdMapRef = useRef<Map<number, number>>(new Map())

  const resolveColumnId = (id: number): number => columnIdMapRef.current.get(id) ?? id
  const resolveCardId = (id: number): number => cardIdMapRef.current.get(id) ?? id

  const flushQueue = useCallback(async () => {
    if (!isValidBoardId || isFlushingRef.current || queueRef.current.length === 0) {
      return
    }

    isFlushingRef.current = true
    setSyncStatus('syncing')

    try {
      while (queueRef.current.length > 0) {
        const task = queueRef.current.shift()!

        if (task.type === 'createColumn') {
          const created = await createBoardColumn(boardId, task.title, task.color)
          columnIdMapRef.current.set(task.tempId, created.column_id)
          setColumns((prev) =>
            prev.map((c) =>
              c.column_id === task.tempId ? { ...c, column_id: created.column_id } : c,
            ),
          )
          setCards((prev) =>
            prev.map((card) =>
              card.column_id === task.tempId ? { ...card, column_id: created.column_id } : card,
            ),
          )
        } else if (task.type === 'editColumn') {
          await editBoardColumn(boardId, resolveColumnId(task.columnId), task.title, task.color)
        } else if (task.type === 'deleteColumn') {
          await deleteBoardColumn(boardId, resolveColumnId(task.columnId))
        } else if (task.type === 'moveColumn') {
          await moveBoardColumn(boardId, resolveColumnId(task.columnId), task.direction)
        } else if (task.type === 'createCard') {
          const realColumnId = resolveColumnId(task.columnId)
          const created = await createCard({
            board_id: boardId,
            column_id: realColumnId,
            title: task.title,
            content: task.content,
            color: task.color,
            sort_index: task.sortIndex,
          })
          cardIdMapRef.current.set(task.tempId, created.card_id)
          setCards((prev) =>
            prev.map((card) =>
              card.card_id === task.tempId ? { ...card, card_id: created.card_id } : card,
            ),
          )
        } else if (task.type === 'editCard') {
          await editCard({
            card_id: resolveCardId(task.cardId),
            board_id: boardId,
            column_id: resolveColumnId(task.columnId),
            title: task.title,
            content: task.content,
            color: task.color,
            sort_index: task.sortIndex,
            is_archived: task.isArchived,
          })
        } else if (task.type === 'deleteCard') {
          await deleteCard(boardId, resolveCardId(task.cardId))
        } else if (task.type === 'orderCards') {
          const realColumnId = resolveColumnId(task.columnId)
          const orders: Record<number, number> = {}
          for (const item of task.orderedCardIds) {
            orders[resolveCardId(item.id)] = item.sortIndex
          }
          await orderColumnCards(boardId, realColumnId, orders)
        }
      }

      setSyncStatus('saved')
    } catch (err) {
      queueRef.current = []
      setSyncStatus('error')
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Ошибка синхронизации с сервером. Состояние восстановлено из БД.')
      }

      try {
        const [colData, cardList] = await Promise.all([
          getBoardColumns(boardId),
          getBoardCards(boardId),
        ])
        setBoard(colData.board)
        setColumns(colData.board_columns)
        setCards(cardList)
      } catch {
        // Оставляем сообщение об ошибке
      }
    } finally {
      isFlushingRef.current = false
    }
  }, [boardId, isValidBoardId])

  // Начальная загрузка доски, колонок и карточек
  useEffect(() => {
    if (!isValidBoardId) {
      return
    }

    let isCancelled = false

    Promise.all([getBoardColumns(boardId), getBoardCards(boardId)])
      .then(([colData, cardList]) => {
        if (!isCancelled) {
          setBoard(colData.board)
          setColumns(colData.board_columns)
          setCards(cardList)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          if (err instanceof ApiError) {
            setError(err.message || formatRequestError(err))
          } else {
            setError('Не удалось загрузить данные доски')
          }
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [boardId, isValidBoardId])

  // Периодическая отправка накопленных изменений (раз в 2 секунды)
  useEffect(() => {
    if (!isValidBoardId) {
      return
    }

    const syncTimer = window.setInterval(() => {
      void flushQueue()
    }, SYNC_INTERVAL_MS)

    const handlePageHide = () => {
      void flushQueue()
    }
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      window.clearInterval(syncTimer)
      window.removeEventListener('pagehide', handlePageHide)
      void flushQueue()
    }
  }, [flushQueue, isValidBoardId])

  // Фоновый опрос актуального состояния доски (раз в 10 секунд, если очередь пуста)
  useEffect(() => {
    if (!isValidBoardId) {
      return
    }

    const pollTimer = window.setInterval(() => {
      if (isFlushingRef.current || queueRef.current.length > 0) {
        return
      }
      Promise.all([getBoardColumns(boardId), getBoardCards(boardId)])
        .then(([colData, cardList]) => {
          if (!isFlushingRef.current && queueRef.current.length === 0) {
            setBoard(colData.board)
            setColumns(colData.board_columns)
            setCards(cardList)
          }
        })
        .catch(() => {
          // Фоновый опрос не прерывает работу пользователя
        })
    }, POLL_INTERVAL_MS)

    return () => {
      window.clearInterval(pollTimer)
    }
  }, [boardId, isValidBoardId])

  // --- Операции с колонками ---

  const addColumn = (rawTitle: string, color?: string | null): boolean => {
    const title = rawTitle.trim()
    if (!title) {
      setError('Введите название колонки')
      return false
    }
    if (title.length > 100) {
      setError('Название колонки не должно превышать 100 символов')
      return false
    }

    setError('')
    const tempId = -Date.now() - Math.floor(Math.random() * 1000)
    const normalizedColor = color || null
    const now = new Date().toISOString()

    setColumns((prev) => {
      const nextPos = prev.length === 0 ? 0 : prev[prev.length - 1].ordinal_position + 1
      return [
        ...prev,
        {
          column_id: tempId,
          board_id: boardId,
          title,
          color: normalizedColor,
          ordinal_position: nextPos,
          created_datetime: now,
          updated_datetime: now,
        },
      ]
    })

    queueRef.current.push({ type: 'createColumn', tempId, title, color: normalizedColor })
    setSyncStatus('pending')
    return true
  }

  const updateColumn = (columnId: number, rawTitle: string, color?: string | null): boolean => {
    const title = rawTitle.trim()
    if (!title) {
      setError('Название колонки не может быть пустым')
      return false
    }
    if (title.length > 100) {
      setError('Название колонки не должно превышать 100 символов')
      return false
    }

    setError('')
    const normalizedColor = color || null

    setColumns((prev) =>
      prev.map((c) => (c.column_id === columnId ? { ...c, title, color: normalizedColor } : c)),
    )

    queueRef.current.push({ type: 'editColumn', columnId, title, color: normalizedColor })
    setSyncStatus('pending')
    return true
  }

  const removeColumn = (columnId: number): boolean => {
    setError('')
    setColumns((prev) => prev.filter((c) => c.column_id !== columnId))
    setCards((prev) => prev.filter((card) => card.column_id !== columnId))
    queueRef.current.push({ type: 'deleteColumn', columnId })
    setSyncStatus('pending')
    return true
  }

  const moveColumn = (columnId: number, direction: 'left' | 'right'): boolean => {
    setError('')

    const idx = columns.findIndex((c) => c.column_id === columnId)
    if (idx === -1) {
      return false
    }

    const targetIdx = direction === 'left' ? idx - 1 : idx + 1
    if (targetIdx < 0 || targetIdx >= columns.length) {
      return false
    }

    setColumns((prev) => {
      const currentIdx = prev.findIndex((c) => c.column_id === columnId)
      if (currentIdx === -1) {
        return prev
      }
      const nextTargetIdx = direction === 'left' ? currentIdx - 1 : currentIdx + 1
      if (nextTargetIdx < 0 || nextTargetIdx >= prev.length) {
        return prev
      }

      const next = [...prev]
      const temp = next[currentIdx]
      next[currentIdx] = next[nextTargetIdx]
      next[nextTargetIdx] = temp

      return next.map((col, position) => ({ ...col, ordinal_position: position }))
    })

    queueRef.current.push({ type: 'moveColumn', columnId, direction })
    setSyncStatus('pending')
    return true
  }

  // --- Операции с карточками ---

  const addCard = (
    columnId: number,
    rawTitle: string,
    rawContent?: string | null,
    color?: string | null,
  ): boolean => {
    const title = rawTitle.trim()
    if (!title) {
      setError('Введите название карточки')
      return false
    }
    if (title.length > 255) {
      setError('Название карточки не должно превышать 255 символов')
      return false
    }

    setError('')
    const tempId = -Date.now() - Math.floor(Math.random() * 1000)
    const content = rawContent && rawContent.trim() !== '' ? rawContent.trim() : null
    const normalizedColor = color || null
    const now = new Date().toISOString()

    const colCards = cards.filter((c) => c.column_id === columnId)
    const maxSort = colCards.reduce((max, c) => Math.max(max, c.sort_index), -1)
    const sortIndex = maxSort + 1

    const optimisticCard: Card = {
      card_id: tempId,
      board_id: boardId,
      column_id: columnId,
      sort_index: sortIndex,
      title,
      content,
      color: normalizedColor,
      is_archived: false,
      created_datetime: now,
      updated_datetime: now,
    }

    setCards((prev) => [...prev, optimisticCard])
    queueRef.current.push({
      type: 'createCard',
      tempId,
      columnId,
      title,
      content,
      color: normalizedColor,
      sortIndex,
    })
    setSyncStatus('pending')
    return true
  }

  const updateCard = (
    cardId: number,
    payload: {
      columnId?: number
      title?: string
      content?: string | null
      color?: string | null
      isArchived?: boolean
    },
  ): boolean => {
    const existing = cards.find((c) => c.card_id === cardId)
    if (!existing) {
      return false
    }

    const title = payload.title !== undefined ? payload.title.trim() : existing.title
    if (!title) {
      setError('Название карточки не может быть пустым')
      return false
    }
    if (title.length > 255) {
      setError('Название карточки не должно превышать 255 символов')
      return false
    }

    setError('')
    const targetColumnId = payload.columnId ?? existing.column_id
    const content =
      payload.content !== undefined
        ? payload.content && payload.content.trim() !== ''
          ? payload.content.trim()
          : null
        : existing.content
    const color = payload.color !== undefined ? payload.color || null : existing.color
    const isArchived = payload.isArchived ?? existing.is_archived

    let sortIndex = existing.sort_index
    if (targetColumnId !== existing.column_id) {
      const targetCards = cards.filter((c) => c.column_id === targetColumnId)
      const maxSort = targetCards.reduce((max, c) => Math.max(max, c.sort_index), -1)
      sortIndex = maxSort + 1
    }

    setCards((prev) =>
      prev.map((c) =>
        c.card_id === cardId
          ? {
              ...c,
              column_id: targetColumnId,
              title,
              content,
              color,
              sort_index: sortIndex,
              is_archived: isArchived,
            }
          : c,
      ),
    )

    queueRef.current.push({
      type: 'editCard',
      cardId,
      columnId: targetColumnId,
      title,
      content,
      color,
      sortIndex,
      isArchived,
    })
    setSyncStatus('pending')
    return true
  }

  const removeCard = (cardId: number): boolean => {
    setError('')
    setCards((prev) => prev.filter((c) => c.card_id !== cardId))
    queueRef.current.push({ type: 'deleteCard', cardId })
    setSyncStatus('pending')
    return true
  }

  const moveCardVertical = (
    columnId: number,
    cardId: number,
    direction: 'up' | 'down',
    includeArchived: boolean,
  ): boolean => {
    setError('')

    const columnAllCards = cards
      .filter((c) => c.column_id === columnId)
      .sort((a, b) => a.sort_index - b.sort_index || a.card_id - b.card_id)

    const visibleCards = includeArchived
      ? columnAllCards
      : columnAllCards.filter((c) => !c.is_archived)

    const visIdx = visibleCards.findIndex((c) => c.card_id === cardId)
    if (visIdx === -1) {
      return false
    }

    const targetVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1
    if (targetVisIdx < 0 || targetVisIdx >= visibleCards.length) {
      return false
    }

    const neighborId = visibleCards[targetVisIdx].card_id

    const idxA = columnAllCards.findIndex((c) => c.card_id === cardId)
    const idxB = columnAllCards.findIndex((c) => c.card_id === neighborId)
    const reordered = [...columnAllCards]
    const tmp = reordered[idxA]
    reordered[idxA] = reordered[idxB]
    reordered[idxB] = tmp

    const orderedCardIds = reordered.map((c, index) => ({ id: c.card_id, sortIndex: index }))
    const sortMap = new Map(orderedCardIds.map((item) => [item.id, item.sortIndex]))

    setCards((prev) =>
      prev.map((c) =>
        c.column_id === columnId && sortMap.has(c.card_id)
          ? { ...c, sort_index: sortMap.get(c.card_id)! }
          : c,
      ),
    )

    queueRef.current.push({ type: 'orderCards', columnId, orderedCardIds })
    setSyncStatus('pending')
    return true
  }

  return {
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
  }
}
