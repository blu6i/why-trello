import { useEffect, useState } from 'react'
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

/**
 * Хук управления колонками выбранной доски (CRUD + move left/right).
 */
export function useBoardColumns(boardId: number) {
  const isValidBoardId = Number.isInteger(boardId) && boardId > 0
  const [board, setBoard] = useState<Board | null>(null)
  const [columns, setColumns] = useState<BoardColumn[]>([])
  const [isLoading, setIsLoading] = useState(isValidBoardId)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState(isValidBoardId ? '' : 'Некорректный идентификатор доски')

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

  const addColumn = async (rawTitle: string, color?: string | null): Promise<boolean> => {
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
    setIsSubmitting(true)
    try {
      const created = await createBoardColumn(boardId, title, color)
      setColumns((prev) => [...prev, created])
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось создать колонку')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const updateColumn = async (
    columnId: number,
    rawTitle: string,
    color?: string | null,
  ): Promise<boolean> => {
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
    setIsSubmitting(true)
    try {
      const updated = await editBoardColumn(boardId, columnId, title, color)
      setColumns((prev) => prev.map((c) => (c.column_id === columnId ? updated : c)))
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось обновить колонку')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const removeColumn = async (columnId: number): Promise<boolean> => {
    setError('')
    setIsSubmitting(true)
    try {
      await deleteBoardColumn(boardId, columnId)
      setColumns((prev) => prev.filter((c) => c.column_id !== columnId))
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось удалить колонку')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  const moveColumn = async (columnId: number, direction: 'left' | 'right'): Promise<boolean> => {
    setError('')
    setIsSubmitting(true)
    try {
      const updatedColumns = await moveBoardColumn(boardId, columnId, direction)
      setColumns(updatedColumns)
      return true
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || formatRequestError(err))
      } else {
        setError('Не удалось переместить колонку')
      }
      return false
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    board,
    columns,
    isLoading,
    isSubmitting,
    error,
    addColumn,
    updateColumn,
    removeColumn,
    moveColumn,
  }
}
