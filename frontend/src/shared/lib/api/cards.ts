import type { Card } from '../../types'
import { request } from './api'

type CardsResponse = {
  cards: Card[]
}

type CardResponse = {
  card: Card
}

export type CreateCardPayload = {
  board_id: number
  column_id: number
  title: string
  content?: string | null
  color?: string | null
  sort_index?: number
  is_archived?: boolean
}

export type EditCardPayload = {
  card_id: number
  board_id: number
  column_id: number
  title: string
  content?: string | null
  color?: string | null
  sort_index?: number
  is_archived?: boolean
}

/**
 * Получение всех карточек доски.
 */
export async function getBoardCards(boardId: number): Promise<Card[]> {
  const response = await request<CardsResponse>(`/api/frontend/boards/${boardId}/cards`)
  return response.cards
}

/**
 * Создание новой карточки в колонке.
 */
export async function createCard(payload: CreateCardPayload): Promise<Card> {
  const response = await request<CardResponse>('/api/frontend/cards/create', {
    method: 'POST',
    body: payload,
  })
  return response.card
}

/**
 * Редактирование карточки (включая перенос в другую колонку и архивацию).
 */
export async function editCard(payload: EditCardPayload): Promise<Card> {
  const response = await request<CardResponse>('/api/frontend/cards/edit', {
    method: 'POST',
    body: payload,
  })
  return response.card
}

/**
 * Удаление карточки с доски.
 */
export async function deleteCard(boardId: number, cardId: number): Promise<void> {
  await request('/api/frontend/cards/delete', {
    method: 'POST',
    body: { board_id: boardId, card_id: cardId },
  })
}

/**
 * Массовое обновление порядка карточек внутри колонки: [card_id => sort_index].
 */
export async function orderColumnCards(
  boardId: number,
  columnId: number,
  orders: Record<number, number>,
): Promise<Card[]> {
  const response = await request<CardsResponse>('/api/frontend/cards/order', {
    method: 'POST',
    body: { board_id: boardId, column_id: columnId, orders },
  })
  return response.cards
}
