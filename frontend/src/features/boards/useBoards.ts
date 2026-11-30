import { useEffect, useState } from 'react'
import {
  ApiError,
  createBoard,
  deleteBoard,
  editBoard,
  formatRequestError,
  getBoards,
} from '../../shared/lib/api'
import type { Board } from '../../shared/types'

/**
 * Хук управления досками пользователя: загрузка, создание, редактирование и удаление.
 */
export function useBoards() {
  const [boards, setBoards] = useState<Board[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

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

  const addBoard = async (rawTitle: string): Promise<boolean> => {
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
    setIsSubmitting(true)
    try {
      const created = await createBoard(title)
      setBoards((prev) => [created, ...prev])
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось создать доску')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const renameBoard = async (boardId: number, rawTitle: string): Promise<boolean> => {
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
    setIsSubmitting(true)
    try {
      const updated = await editBoard(boardId, title)
      setBoards((prev) => prev.map((b) => (b.board_id === boardId ? updated : b)))
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось обновить доску')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const removeBoard = async (boardId: number): Promise<boolean> => {
    setError('')
    setIsSubmitting(true)
    try {
      await deleteBoard(boardId)
      setBoards((prev) => prev.filter((b) => b.board_id !== boardId))
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось удалить доску')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  return { boards, isLoading, isSubmitting, error, setError, addBoard, renameBoard, removeBoard }
}
