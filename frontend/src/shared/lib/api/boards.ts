import type { Board } from '../../types'
import { request } from './api'

type BoardsResponse = {
  boards: Board[]
}

type BoardResponse = {
  board: Board
}

/**
 * Получение списка досок текущего авторизованного пользователя.
 */
export async function getBoards(): Promise<Board[]> {
  const response = await request<BoardsResponse>('/api/frontend/boards')
  return response.boards
}

/**
 * Создание новой доски.
 */
export async function createBoard(title: string): Promise<Board> {
  const response = await request<BoardResponse>('/api/frontend/boards/create', {
    method: 'POST',
    body: { title },
  })
  return response.board
}

/**
 * Редактирование названия существующей доски.
 */
export async function editBoard(boardId: number, title: string): Promise<Board> {
  const response = await request<BoardResponse>('/api/frontend/boards/edit', {
    method: 'POST',
    body: { board_id: boardId, title },
  })
  return response.board
}

/**
 * Удаление доски по идентификатору.
 */
export async function deleteBoard(boardId: number): Promise<void> {
  await request('/api/frontend/boards/delete', {
    method: 'POST',
    body: { board_id: boardId },
  })
}
