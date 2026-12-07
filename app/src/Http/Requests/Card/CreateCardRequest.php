<?php

declare(strict_types=1);

namespace App\Http\Requests\Card;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\MaxLengthValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Http\Validation\Rules\StringValidator;
use App\Models\Board;
use App\Models\BoardColumn;
use App\Models\Card;

/**
 * Класс запроса на создание новой карточки в колонке доски.
 *
 * Принимает все поля таблицы cards, кроме card_id и дат:
 * board_id, column_id, title, content, color, sort_index, is_archived.
 */
final class CreateCardRequest extends AbstractRequest
{
    private ?Board $board = null;

    private ?BoardColumn $column = null;

    /**
     * Правила валидации входных параметров создания карточки.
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
                new MaxLengthValidator(255),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики:
     * 1. Проверка авторизации пользователя.
     * 2. Проверка прав пользователя на доску (owner_user_id).
     * 3. Проверка принадлежности колонки данной доске.
     * 4. Проверка опциональных полей (content, color, sort_index).
     *
     * @return bool True, если все проверки пройдены.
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
            $this->errors['logic'] = 'Колонка не найдена на этой доске.';

            return false;
        }

        $content = $this->getParam('content');
        if ($content !== null && ! is_string($content)) {
            $this->errors['logic'] = 'Описание карточки должно быть строкой.';

            return false;
        }

        $color = $this->getParam('color');
        if ($color !== null && (! is_string($color) || mb_strlen(trim($color)) > 50)) {
            $this->errors['logic'] = 'Некорректное значение цвета карточки (максимум 50 символов).';

            return false;
        }

        $sortIndex = $this->getParam('sort_index');
        if ($sortIndex !== null) {
            if (filter_var($sortIndex, FILTER_VALIDATE_INT) === false || (int) $sortIndex < 0) {
                $this->errors['logic'] = 'Индекс сортировки должен быть неотрицательным целым числом.';

                return false;
            }

            $existsSort = Card::where('board_id', $board->board_id)
                ->where('column_id', $column->column_id)
                ->where('sort_index', (int) $sortIndex)
                ->exists();

            if ($existsSort) {
                $this->errors['logic'] = 'Карточка с таким индексом сортировки уже существует в этой колонке.';

                return false;
            }
        }

        $this->board = $board;
        $this->column = $column;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: создание карточки в БД.
     *
     * @return ResponseModelInterface Модель ответа с созданной карточкой.
     */
    public function execute(): ResponseModelInterface
    {
        $title = trim((string) $this->getParam('title', ''));

        $rawContent = $this->getParam('content');
        $content = is_string($rawContent) && trim($rawContent) !== '' ? trim($rawContent) : null;

        $rawColor = $this->getParam('color');
        $color = is_string($rawColor) && trim($rawColor) !== '' ? trim($rawColor) : null;

        $rawSortIndex = $this->getParam('sort_index');
        if ($rawSortIndex !== null) {
            $sortIndex = (int) $rawSortIndex;
        } else {
            $maxSort = Card::where('board_id', $this->board->board_id)
                ->where('column_id', $this->column->column_id)
                ->max('sort_index');
            $sortIndex = $maxSort === null ? 0 : ((int) $maxSort + 1);
        }

        $isArchived = (bool) $this->getParam('is_archived', false);

        $card = Card::create([
            'board_id' => $this->board->board_id,
            'column_id' => $this->column->column_id,
            'title' => $title,
            'content' => $content,
            'color' => $color,
            'sort_index' => $sortIndex,
            'is_archived' => $isArchived,
        ]);

        $card->refresh();

        return new SuccessResponseModel(
            'Карточка создана успешно.',
            ['card' => $card->toArray()],
            201
        );
    }
}
