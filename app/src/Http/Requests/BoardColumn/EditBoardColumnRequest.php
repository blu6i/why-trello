<?php

declare(strict_types=1);

namespace App\Http\Requests\BoardColumn;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\MaxLengthValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Http\Validation\Rules\StringValidator;
use App\Models\Board;
use App\Models\BoardColumn;

/**
 * Класс запроса на редактирование колонки доски.
 */
final class EditBoardColumnRequest extends AbstractRequest
{
    private ?BoardColumn $column = null;

    /**
     * Правила валидации входных параметров редактирования колонки.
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
            'title' => [
                new RequiredValidator,
                new StringValidator,
                new MaxLengthValidator(100),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав на доску и принадлежности колонки доске.
     *
     * @return bool True, если доска и колонка доступны пользователю.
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

        $color = $this->getParam('color');
        if ($color !== null && (! is_string($color) || mb_strlen(trim($color)) > 50)) {
            $this->errors['logic'] = 'Некорректное значение цвета колонки (максимум 50 символов).';

            return false;
        }

        $this->column = $column;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: обновление названия и цвета колонки.
     *
     * @return ResponseModelInterface Модель ответа с обновленной колонкой.
     */
    public function execute(): ResponseModelInterface
    {
        $this->column->title = trim((string) $this->getParam('title', ''));

        if (array_key_exists('color', $this->parameters)) {
            $rawColor = $this->getParam('color');
            $this->column->color = is_string($rawColor) && trim($rawColor) !== '' ? trim($rawColor) : null;
        }

        $this->column->save();
        $this->column->refresh();

        return new SuccessResponseModel(
            'Колонка обновлена успешно.',
            ['board_column' => $this->column->toArray()]
        );
    }
}
