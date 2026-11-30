<?php

declare(strict_types=1);

namespace App\Http\Requests\BoardColumn;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Http\Validation\Rules\StringValidator;
use App\Models\Board;
use App\Models\BoardColumn;
use Illuminate\Database\Capsule\Manager as Capsule;

/**
 * Класс запроса на перемещение колонки влево или вправо (move left/right).
 */
final class MoveBoardColumnRequest extends AbstractRequest
{
    private ?Board $board = null;

    /** @var BoardColumn[] */
    private array $orderedColumns = [];

    private int $currentIndex = -1;

    private string $direction = '';

    /**
     * Правила валидации входных параметров перемещения колонки.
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
            'direction' => [
                new RequiredValidator,
                new StringValidator,
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав, направления (left/right) и граничных позиций.
     *
     * @return bool True, если перемещение возможно.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        $direction = strtolower(trim((string) $this->getParam('direction', '')));
        if (! in_array($direction, ['left', 'right'], true)) {
            $this->errors['logic'] = 'Некорректное направление перемещения (допустимо left или right).';

            return false;
        }
        $this->direction = $direction;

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

        $columns = BoardColumn::where('board_id', $board->board_id)
            ->orderBy('ordinal_position', 'asc')
            ->orderBy('column_id', 'asc')
            ->get()
            ->all();

        $foundIndex = -1;
        foreach ($columns as $idx => $col) {
            if ((int) $col->column_id === $columnId) {
                $foundIndex = $idx;
                break;
            }
        }

        if ($foundIndex === -1) {
            $this->errors['logic'] = 'Колонка не найдена или нет прав доступа.';

            return false;
        }

        if ($direction === 'left' && $foundIndex === 0) {
            $this->errors['logic'] = 'Колонка уже находится в крайней левой позиции.';

            return false;
        }

        if ($direction === 'right' && $foundIndex === count($columns) - 1) {
            $this->errors['logic'] = 'Колонка уже находится в крайней правой позиции.';

            return false;
        }

        $this->board = $board;
        $this->orderedColumns = $columns;
        $this->currentIndex = $foundIndex;

        return true;
    }

    /**
     * Выполнение полезной нагрузки: атомарный обмен ordinal_position с соседней колонкой.
     *
     * @return ResponseModelInterface Модель ответа с обновленным списком колонок.
     */
    public function execute(): ResponseModelInterface
    {
        $targetIndex = $this->direction === 'left'
            ? $this->currentIndex - 1
            : $this->currentIndex + 1;

        Capsule::connection()->transaction(function () use ($targetIndex): void {
            // Нормализуем позиции 0..N-1 и меняем местами текущую и соседнюю колонки
            $columns = $this->orderedColumns;
            $temp = $columns[$this->currentIndex];
            $columns[$this->currentIndex] = $columns[$targetIndex];
            $columns[$targetIndex] = $temp;

            foreach ($columns as $index => $col) {
                if ((int) $col->ordinal_position !== $index) {
                    $col->ordinal_position = $index;
                    $col->save();
                }
            }
        });

        $updated = BoardColumn::where('board_id', $this->board->board_id)
            ->orderBy('ordinal_position', 'asc')
            ->orderBy('column_id', 'asc')
            ->get()
            ->toArray();

        return new SuccessResponseModel(
            'Позиция колонки обновлена.',
            ['board_columns' => $updated]
        );
    }
}
