<?php

declare(strict_types=1);

namespace App\Http\Requests\Card;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Models\Board;
use App\Models\Card;

/**
 * Класс запроса на удаление карточки с доски.
 */
final class DeleteCardRequest extends AbstractRequest
{
    private ?Card $card = null;

    /**
     * Правила валидации входных параметров удаления карточки.
     *
     * @return array<string, mixed> Набор параметров-валидаторов.
     */
    protected function rules(): array
    {
        return [
            'board_id' => [
                new RequiredValidator,
                new IntegerValidator,
            ],
            'card_id' => [
                new RequiredValidator,
                new IntegerValidator,
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав пользователя на доску и принадлежности карточки доске.
     *
     * @return bool True, если карточку можно удалить.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        $boardId = (int) $this->getParam('board_id', 0);
        $cardId = (int) $this->getParam('card_id', 0);

        if ($boardId <= 0 || $cardId <= 0) {
            $this->errors['logic'] = 'Некорректный идентификатор доски или карточки.';

            return false;
        }

        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $this->user->user_id)
            ->first();

        if ($board === null) {
            $this->errors['logic'] = 'Доска не найдена или нет прав доступа.';

            return false;
        }

        $card = Card::where('card_id', $cardId)
            ->where('board_id', $board->board_id)
            ->first();

        if ($card === null) {
            $this->errors['logic'] = 'Карточка не найдена на этой доске.';

            return false;
        }

        $this->card = $card;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: удаление карточки из БД.
     *
     * @return ResponseModelInterface Пустая модель успешного ответа.
     */
    public function execute(): ResponseModelInterface
    {
        $this->card->delete();

        return new SuccessResponseModel('Карточка успешно удалена.', []);
    }
}
