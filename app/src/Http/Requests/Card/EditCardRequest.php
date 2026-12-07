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
 * Класс запроса на редактирование карточки.
 *
 * Принимает все поля таблицы cards, кроме дат:
 * card_id, board_id, column_id, sort_index, title, content, color, is_archived.
 */
final class EditCardRequest extends AbstractRequest
{
    private ?Card $card = null;

    private ?BoardColumn $targetColumn = null;

    /**
     * Правила валидации входных параметров редактирования карточки.
     *
     * @return array<string, mixed> Набор параметров-валидаторов.
     */
    protected function rules(): array
    {
        return [
            'card_id' => [
                new RequiredValidator,
                new IntegerValidator,
            ],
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
     * 1. Право пользователя на доску.
     * 2. Существование карточки на этой доске.
     * 3. Принадлежность целевой колонки этой же доске.
     * 4. Уникальность sort_index в целевой колонке (если указан).
     *
     * @return bool True, если карточку можно обновить.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        $boardId = (int) $this->getParam('board_id', 0);
        $columnId = (int) $this->getParam('column_id', 0);
        $cardId = (int) $this->getParam('card_id', 0);

        if ($boardId <= 0 || $columnId <= 0 || $cardId <= 0) {
            $this->errors['logic'] = 'Некорректные идентификаторы доски, колонки или карточки.';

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

        $targetColumn = BoardColumn::where('column_id', $columnId)
            ->where('board_id', $board->board_id)
            ->first();

        if ($targetColumn === null) {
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

            $duplicateSort = Card::where('board_id', $board->board_id)
                ->where('column_id', $targetColumn->column_id)
                ->where('sort_index', (int) $sortIndex)
                ->where('card_id', '!=', $card->card_id)
                ->exists();

            if ($duplicateSort) {
                $this->errors['logic'] = 'Карточка с таким индексом сортировки уже существует в этой колонке.';

                return false;
            }
        }

        $this->card = $card;
        $this->targetColumn = $targetColumn;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: сохранение изменений карточки.
     *
     * @return ResponseModelInterface Модель ответа с обновленной карточкой.
     */
    public function execute(): ResponseModelInterface
    {
        $columnChanged = (int) $this->card->column_id !== (int) $this->targetColumn->column_id;

        $this->card->column_id = $this->targetColumn->column_id;
        $this->card->title = trim((string) $this->getParam('title', ''));

        if (array_key_exists('content', $this->parameters)) {
            $rawContent = $this->getParam('content');
            $this->card->content = is_string($rawContent) && trim($rawContent) !== '' ? trim($rawContent) : null;
        }

        if (array_key_exists('color', $this->parameters)) {
            $rawColor = $this->getParam('color');
            $this->card->color = is_string($rawColor) && trim($rawColor) !== '' ? trim($rawColor) : null;
        }

        if (array_key_exists('is_archived', $this->parameters)) {
            $this->card->is_archived = (bool) $this->getParam('is_archived');
        }

        $rawSortIndex = $this->getParam('sort_index');
        if ($rawSortIndex !== null) {
            $this->card->sort_index = (int) $rawSortIndex;
        } elseif ($columnChanged) {
            $maxSort = Card::where('board_id', $this->card->board_id)
                ->where('column_id', $this->targetColumn->column_id)
                ->max('sort_index');
            $this->card->sort_index = $maxSort === null ? 0 : ((int) $maxSort + 1);
        }

        $this->card->save();
        $this->card->refresh();

        return new SuccessResponseModel(
            'Карточка обновлена успешно.',
            ['card' => $this->card->toArray()]
        );
    }
}
