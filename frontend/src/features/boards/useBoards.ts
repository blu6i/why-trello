import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  createBoard,
  deleteBoard,
  editBoard,
  formatRequestError,
  getBoards,
} from '../../shared/lib/api'
import type { Board } from '../../shared/types'

const SYNC_INTERVAL_MS = 2000
const POLL_INTERVAL_MS = 10000

type SyncStatus = 'idle' | 'pending' | 'syncing' | 'saved' | 'error'

type BoardMutation =
  | { type: 'create'; tempId: number; title: string }
  | { type: 'edit'; boardId: number; title: string }
  | { type: 'delete'; boardId: number }

/**
 * Хук управления досками с оптимистичным UI и фоновой периодической синхронизацией:
 * изменения применяются мгновенно, а отправка на сервер и опрос БД идут в фоне раз в N секунд.
 */
export function useBoards() {
  const [boards, setBoards] = useState<Board[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [error, setError] = useState('')

  const queueRef = useRef<BoardMutation[]>([])
  const isFlushingRef = useRef(false)
  const idMapRef = useRef<Map<number, number>>(new Map())

  const resolveId = (id: number): number => idMapRef.current.get(id) ?? id

  const flushQueue = useCallback(async () => {
    if (isFlushingRef.current || queueRef.current.length === 0) {
      return
    }

    isFlushingRef.current = true
    setSyncStatus('syncing')

    try {
      while (queueRef.current.length > 0) {
        const task = queueRef.current.shift()!

        if (task.type === 'create') {
          const created = await createBoard(task.title)
          idMapRef.current.set(task.tempId, created.board_id)
          setBoards((prev) => prev.map((b) => (b.board_id === task.tempId ? created : b)))
        } else if (task.type === 'edit') {
          const realId = resolveId(task.boardId)
          const updated = await editBoard(realId, task.title)
          setBoards((prev) => prev.map((b) => (b.board_id === realId ? updated : b)))
        } else if (task.type === 'delete') {
          const realId = resolveId(task.boardId)
          await deleteBoard(realId)
        }
      }

      setSyncStatus('saved')
    } catch (err) {
      queueRef.current = []
      setSyncStatus('error')
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Ошибка синхронизации с сервером. Состояние обновлено из БД.')
      }

      // Откатываем локальное состояние к актуальным данным из БД
      try {
        const fresh = await getBoards()
        setBoards(fresh)
      } catch {
        // Оставляем предыдущее сообщение об ошибке
      }
    } finally {
      isFlushingRef.current = false
    }
  }, [])

  // Начальная загрузка
  useEffect(() => {
    let isCancelled = false

    getBoards()
      .then((list) => {
        if (!isCancelled) {
          setBoards(list)
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          if (err instanceof ApiError) {
            setError(err.message || formatRequestError(err))
          } else {
            setError('Не удалось загрузить список досок')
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
  }, [])

  // Периодическая отправка накопленных изменений (раз в 2 секунды)
  useEffect(() => {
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
    }
  }, [flushQueue])

  // Фоновый опрос актуального состояния досок (раз в 10 секунд, когда очередь пуста)
  useEffect(() => {
    const pollTimer = window.setInterval(() => {
      if (isFlushingRef.current || queueRef.current.length > 0) {
        return
      }
      getBoards()
        .then((list) => {
          if (!isFlushingRef.current && queueRef.current.length === 0) {
            setBoards(list)
          }
        })
        .catch(() => {
          // Фоновый опрос не должен мешать пользователю баннером при временном сбое
        })
    }, POLL_INTERVAL_MS)

    return () => {
      window.clearInterval(pollTimer)
    }
  }, [])

  const addBoard = (rawTitle: string): boolean => {
    const title = rawTitle.trim()
    if (!title) {
      setError('Введите название доски')
      return false
    }
    if (title.length > 150) {
      setError('Название доски не должно превышать 150 символов')
      return false
    }

    setError('')
    const tempId = -Date.now() - Math.floor(Math.random() * 1000)
    const now = new Date().toISOString()

    const optimisticBoard: Board = {
      board_id: tempId,
      owner_user_id: 0,
      title,
      is_public: false,
      created_datetime: now,
      updated_datetime: now,
    }

    setBoards((prev) => [optimisticBoard, ...prev])
    queueRef.current.push({ type: 'create', tempId, title })
    setSyncStatus('pending')
    return true
  }

  const renameBoard = (boardId: number, rawTitle: string): boolean => {
    const title = rawTitle.trim()
    if (!title) {
      setError('Название доски не может быть пустым')
      return false
    }
    if (title.length > 150) {
      setError('Название доски не должно превышать 150 символов')
      return false
    }

    setError('')
    setBoards((prev) => prev.map((b) => (b.board_id === boardId ? { ...b, title } : b)))
    queueRef.current.push({ type: 'edit', boardId, title })
    setSyncStatus('pending')
    return true
  }

  const removeBoard = (boardId: number): boolean => {
    setError('')
    setBoards((prev) => prev.filter((b) => b.board_id !== boardId))
    queueRef.current.push({ type: 'delete', boardId })
    setSyncStatus('pending')
    return true
  }

  return { boards, isLoading, syncStatus, error, addBoard, renameBoard, removeBoard }
}
