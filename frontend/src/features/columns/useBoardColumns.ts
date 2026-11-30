import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  createBoardColumn,
  deleteBoardColumn,
  editBoardColumn,
  formatRequestError,
  getBoardColumns,
  moveBoardColumn,
} from '../../shared/lib/api'
import type { Board, BoardColumn } from '../../shared/types'

const SYNC_INTERVAL_MS = 2000
const POLL_INTERVAL_MS = 10000

type SyncStatus = 'idle' | 'pending' | 'syncing' | 'saved' | 'error'

type ColumnMutation =
  | { type: 'create'; tempId: number; title: string; color: string | null }
  | { type: 'edit'; columnId: number; title: string; color: string | null }
  | { type: 'delete'; columnId: number }
  | { type: 'move'; columnId: number; direction: 'left' | 'right' }

/**
 * Хук управления колонками доски с оптимистичным UI и фоновой периодической синхронизацией.
 * Пользователь может редактировать и двигать колонки без задержек и блокировок интерфейса.
 */
export function useBoardColumns(boardId: number) {
  const isValidBoardId = Number.isInteger(boardId) && boardId > 0
  const [board, setBoard] = useState<Board | null>(null)
  const [columns, setColumns] = useState<BoardColumn[]>([])
  const [isLoading, setIsLoading] = useState(isValidBoardId)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [error, setError] = useState(isValidBoardId ? '' : 'Некорректный идентификатор доски')

  const queueRef = useRef<ColumnMutation[]>([])
  const isFlushingRef = useRef(false)
  const idMapRef = useRef<Map<number, number>>(new Map())

  const resolveId = (id: number): number => idMapRef.current.get(id) ?? id

  const flushQueue = useCallback(async () => {
    if (!isValidBoardId || isFlushingRef.current || queueRef.current.length === 0) {
      return
    }

    isFlushingRef.current = true
    setSyncStatus('syncing')

    try {
      while (queueRef.current.length > 0) {
        const task = queueRef.current.shift()!

        if (task.type === 'create') {
          const created = await createBoardColumn(boardId, task.title, task.color)
          idMapRef.current.set(task.tempId, created.column_id)
          setColumns((prev) =>
            prev.map((c) =>
              c.column_id === task.tempId ? { ...c, column_id: created.column_id } : c,
            ),
          )
        } else if (task.type === 'edit') {
          const realId = resolveId(task.columnId)
          await editBoardColumn(boardId, realId, task.title, task.color)
        } else if (task.type === 'delete') {
          const realId = resolveId(task.columnId)
          await deleteBoardColumn(boardId, realId)
        } else if (task.type === 'move') {
          const realId = resolveId(task.columnId)
          await moveBoardColumn(boardId, realId, task.direction)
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

      // Откатываем локальное состояние к актуальному серверному снимку
      try {
        const fresh = await getBoardColumns(boardId)
        setBoard(fresh.board)
        setColumns(fresh.board_columns)
      } catch {
        // Оставляем сообщение об ошибке
      }
    } finally {
      isFlushingRef.current = false
    }
  }, [boardId, isValidBoardId])

  // Начальная загрузка доски и колонок
  useEffect(() => {
    if (!isValidBoardId) {
      return
    }

    let isCancelled = false

    getBoardColumns(boardId)
      .then((data) => {
        if (!isCancelled) {
          setBoard(data.board)
          setColumns(data.board_columns)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          if (err instanceof ApiError) {
            setError(err.message || formatRequestError(err))
          } else {
            setError('Не удалось загрузить колонки доски')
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
      getBoardColumns(boardId)
        .then((data) => {
          if (!isFlushingRef.current && queueRef.current.length === 0) {
            setBoard(data.board)
            setColumns(data.board_columns)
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
      const optimisticColumn: BoardColumn = {
        column_id: tempId,
        board_id: boardId,
        title,
        color: normalizedColor,
        ordinal_position: nextPos,
        created_datetime: now,
        updated_datetime: now,
      }
      return [...prev, optimisticColumn]
    })

    queueRef.current.push({ type: 'create', tempId, title, color: normalizedColor })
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

    queueRef.current.push({ type: 'edit', columnId, title, color: normalizedColor })
    setSyncStatus('pending')
    return true
  }

  const removeColumn = (columnId: number): boolean => {
    setError('')
    setColumns((prev) => prev.filter((c) => c.column_id !== columnId))
    queueRef.current.push({ type: 'delete', columnId })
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

    queueRef.current.push({ type: 'move', columnId, direction })
    setSyncStatus('pending')
    return true
  }

  return {
    board,
    columns,
    isLoading,
    syncStatus,
    error,
    addColumn,
    updateColumn,
    removeColumn,
    moveColumn,
  }
}
