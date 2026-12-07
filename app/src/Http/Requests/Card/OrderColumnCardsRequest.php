<?php

declare(strict_types=1);

namespace App\Http\Requests\Card;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\ArrayValidator;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Models\Board;
use App\Models\BoardColumn;
use App\Models\Card;
use Illuminate\Database\Capsule\Manager as Capsule;

/**
 * Класс запроса массового обновления порядка карточек в колонке (orderColumnCardsAction).
 *
 * Ожидает параметры: board_id, column_id, orders => [card_id => sort_index, ...].
 * Массовое обновление выполняется внутри транзакции БД.
 */
final class OrderColumnCardsRequest extends AbstractRequest
{
    private ?Board $board = null;

    private ?BoardColumn $column = null;

    /** @var array<int, int> Карта [card_id => sort_index] */
    private array $normalizedOrders = [];

    /**
     * Правила валидации входных параметров (с использованием ArrayValidator).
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
            'orders' => [
                new RequiredValidator,
                new ArrayValidator(false),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики:
     * 1. Право пользователя на доску.
     * 2. Принадлежность колонки данной доске.
     * 3. Принадлежность всех карточек из orders к данной колонке и доске.
     * 4. Уникальность значений sort_index (без дубликатов).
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

        $rawOrders = $this->getParam('orders', []);
        if (! is_array($rawOrders) || count($rawOrders) === 0) {
            $this->errors['logic'] = 'Список позиций карточек (orders) должен быть непустым массивом.';

            return false;
        }

        $normalized = [];
        $usedSortIndexes = [];

        foreach ($rawOrders as $cardIdRaw => $sortIndexRaw) {
            if (filter_var($cardIdRaw, FILTER_VALIDATE_INT) === false || (int) $cardIdRaw <= 0) {
                $this->errors['logic'] = 'Все ключи в orders должны быть корректными положительными ID карточек.';

                return false;
            }

            if (filter_var($sortIndexRaw, FILTER_VALIDATE_INT) === false || (int) $sortIndexRaw < 0) {
                $this->errors['logic'] = 'Все значения sort_index должны быть неотрицательными целыми числами.';

                return false;
            }

            $cardId = (int) $cardIdRaw;
            $sortIndex = (int) $sortIndexRaw;

            if (isset($usedSortIndexes[$sortIndex])) {
                $this->errors['logic'] = "Индексы сортировки должны быть уникальными (дублируется значение {$sortIndex}).";

                return false;
            }

            $usedSortIndexes[$sortIndex] = true;
            $normalized[$cardId] = $sortIndex;
        }

        // Проверяем, что все переданные карточки принадлежат именно этой колонке данной доски
        $cardIds = array_keys($normalized);
        $validCardsCount = Card::where('board_id', $board->board_id)
            ->where('column_id', $column->column_id)
            ->whereIn('card_id', $cardIds)
            ->count();

        if ($validCardsCount !== count($cardIds)) {
            $this->errors['logic'] = 'Одна или несколько карточек не принадлежат указанной колонке этой доски.';

            return false;
        }

        // Проверяем отсутствие конфликтов с карточками этой колонки, которые не вошли в orders
        $conflictingSort = Card::where('board_id', $board->board_id)
            ->where('column_id', $column->column_id)
            ->whereNotIn('card_id', $cardIds)
            ->whereIn('sort_index', array_values($normalized))
            ->exists();

        if ($conflictingSort) {
            $this->errors['logic'] = 'Индекс сортировки конфликтует с другой карточкой в этой колонке.';

            return false;
        }

        $this->board = $board;
        $this->column = $column;
        $this->normalizedOrders = $normalized;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: массовое обновление sort_index в транзакции БД.
     *
     * @return ResponseModelInterface Модель ответа с отсортированными карточками колонки.
     */
    public function execute(): ResponseModelInterface
    {
        Capsule::connection()->transaction(function (): void {
            foreach ($this->normalizedOrders as $cardId => $sortIndex) {
                Card::where('card_id', $cardId)
                    ->where('board_id', $this->board->board_id)
                    ->where('column_id', $this->column->column_id)
                    ->update(['sort_index' => $sortIndex]);
            }
        });

        $cards = Card::where('board_id', $this->board->board_id)
            ->where('column_id', $this->column->column_id)
            ->orderBy('sort_index', 'asc')
            ->orderBy('card_id', 'asc')
            ->get()
            ->toArray();

        return new SuccessResponseModel(
            'Порядок карточек обновлён.',
            ['cards' => $cards]
        );
    }
}
