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
 * Класс запроса на создание новой колонки на доске.
 */
final class CreateBoardColumnRequest extends AbstractRequest
{
    private ?Board $board = null;

    /**
     * Правила валидации входных параметров создания колонки.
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
            'title' => [
                new RequiredValidator,
                new StringValidator,
                new MaxLengthValidator(100),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав владельца на доску и корректности цвета.
     *
     * @return bool True, если доска принадлежит пользователю и цвет валиден.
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

        $color = $this->getParam('color');
        if ($color !== null && (! is_string($color) || mb_strlen(trim($color)) > 50)) {
            $this->errors['logic'] = 'Некорректное значение цвета колонки (максимум 50 символов).';

            return false;
        }

        $this->board = $board;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: вычисление следующей позиции и создание колонки.
     *
     * @return ResponseModelInterface Модель ответа с созданной колонкой.
     */
    public function execute(): ResponseModelInterface
    {
        $title = trim((string) $this->getParam('title', ''));
        $rawColor = $this->getParam('color');
        $color = is_string($rawColor) && trim($rawColor) !== '' ? trim($rawColor) : null;

        $maxPosition = BoardColumn::where('board_id', $this->board->board_id)->max('ordinal_position');
        $nextPosition = $maxPosition === null ? 0 : ((int) $maxPosition + 1);

        $column = BoardColumn::create([
            'board_id' => $this->board->board_id,
            'title' => $title,
            'color' => $color,
            'ordinal_position' => $nextPosition,
        ]);

        $column->refresh();

        return new SuccessResponseModel(
            'Колонка создана успешно.',
            ['board_column' => $column->toArray()],
            201
        );
    }
}
