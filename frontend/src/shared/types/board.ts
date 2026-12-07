export type Board = {
  board_id: number
  owner_user_id: number
  title: string
  is_public: boolean
  created_datetime: string
  updated_datetime: string
}

export type BoardColumn = {
  column_id: number
  board_id: number
  title: string
  color: string | null
  ordinal_position: number
  created_datetime: string
  updated_datetime: string
}

export type Card = {
  card_id: number
  board_id: number
  column_id: number
  sort_index: number
  title: string
  content: string | null
  color: string | null
  is_archived: boolean
  created_datetime: string
  updated_datetime: string
}
