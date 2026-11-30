<?php

declare(strict_types=1);

namespace App\Http\Requests\Board;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Models\Board;

/**
 * Класс запроса на удаление доски.
 */
final class DeleteBoardRequest extends AbstractRequest
{
    private ?Board $board = null;

    /**
     * Правила валидации входных параметров удаления доски.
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
        ];
    }

    /**
     * Валидация бизнес-логики: проверка существования доски и прав владельца.
     *
     * @return bool True, если доска существует и принадлежит пользователю.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        $boardId = (int) $this->getParam('board_id', 0);
        if ($boardId <= 0) {
            $this->errors['logic'] = 'Некорректный идентификатор доски.';

            return false;
        }

        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $this->user->user_id)
            ->first();

        if ($board === null) {
            $this->errors['logic'] = 'Доска не найдена или нет прав доступа.';

            return false;
        }

        $this->board = $board;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: удаление доски (каскадно удаляются колонки и карточки).
     *
     * @return ResponseModelInterface Пустая модель успешного ответа.
     */
    public function execute(): ResponseModelInterface
    {
        $this->board->delete();

        return new SuccessResponseModel('Доска успешно удалена.', []);
    }
}
