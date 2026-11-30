<?php

declare(strict_types=1);

namespace App\Http\Requests\BoardColumn;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Models\Board;
use App\Models\BoardColumn;

/**
 * Класс запроса на удаление колонки с доски.
 */
final class DeleteBoardColumnRequest extends AbstractRequest
{
    private ?BoardColumn $column = null;

    /**
     * Правила валидации входных параметров удаления колонки.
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
            'column_id' => [
                new RequiredValidator,
                new IntegerValidator,
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав владельца и принадлежности колонки доске.
     *
     * @return bool True, если колонку можно удалить.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        $boardId = (int) $this->getParam('board_id', 0);
        $columnId = (int) $this->getParam('column_id', 0);

        if ($boardId <= 0 || $columnId <= 0) {
            $this->errors['logic'] = 'Некорректный идентификатор доски или колонки.';

            return false;
        }

        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $this->user->user_id)
            ->first();

        if ($board === null) {
            $this->errors['logic'] = 'Доска не найдена или нет прав доступа.';

            return false;
        }

        $column = BoardColumn::where('column_id', $columnId)
            ->where('board_id', $board->board_id)
            ->first();

        if ($column === null) {
            $this->errors['logic'] = 'Колонка не найдена или нет прав доступа.';

            return false;
        }

        $this->column = $column;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: удаление колонки из БД.
     *
     * @return ResponseModelInterface Пустая модель успешного ответа.
     */
    public function execute(): ResponseModelInterface
    {
        $this->column->delete();

        return new SuccessResponseModel('Колонка успешно удалена.', []);
    }
}
