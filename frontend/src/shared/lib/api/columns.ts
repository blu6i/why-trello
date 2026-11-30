import type { Board, BoardColumn } from '../../types'
import { request } from './api'

type BoardColumnsResponse = {
  board: Board
  board_columns: BoardColumn[]
}

type ColumnResponse = {
  board_column: BoardColumn
}

type MoveColumnsResponse = {
  board_columns: BoardColumn[]
}

/**
 * Получение доски и списка её колонок, отсортированных по ordinal_position.
 */
export async function getBoardColumns(
  boardId: number,
): Promise<{ board: Board; board_columns: BoardColumn[] }> {
  const response = await request<BoardColumnsResponse>(`/api/frontend/boards/${boardId}/columns`)
  return {
    board: response.board,
    board_columns: response.board_columns,
  }
}

/**
 * Создание новой колонки на доске.
 */
export async function createBoardColumn(
  boardId: number,
  title: string,
  color?: string | null,
): Promise<BoardColumn> {
  const response = await request<ColumnResponse>('/api/frontend/columns/create', {
    method: 'POST',
    body: { board_id: boardId, title, color: color || null },
  })
  return response.board_column
}

/**
 * Редактирование названия и цвета колонки.
 */
export async function editBoardColumn(
  boardId: number,
  columnId: number,
  title: string,
  color?: string | null,
): Promise<BoardColumn> {
  const response = await request<ColumnResponse>('/api/frontend/columns/edit', {
    method: 'POST',
    body: { board_id: boardId, column_id: columnId, title, color: color ?? null },
  })
  return response.board_column
}

/**
 * Удаление колонки с доски.
 */
export async function deleteBoardColumn(boardId: number, columnId: number): Promise<void> {
  await request('/api/frontend/columns/delete', {
    method: 'POST',
    body: { board_id: boardId, column_id: columnId },
  })
}

/**
 * Перемещение колонки влево или вправо (move left / right).
 */
export async function moveBoardColumn(
  boardId: number,
  columnId: number,
  direction: 'left' | 'right',
): Promise<BoardColumn[]> {
  const response = await request<MoveColumnsResponse>('/api/frontend/columns/move', {
    method: 'POST',
    body: { board_id: boardId, column_id: columnId, direction },
  })
  return response.board_columns
}
