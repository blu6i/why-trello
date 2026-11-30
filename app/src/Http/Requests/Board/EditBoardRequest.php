<?php

declare(strict_types=1);

namespace App\Http\Requests\Board;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\IntegerValidator;
use App\Http\Validation\Rules\MaxLengthValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Http\Validation\Rules\StringValidator;
use App\Models\Board;

/**
 * Класс запроса на редактирование существующей доски.
 */
final class EditBoardRequest extends AbstractRequest
{
    private ?Board $board = null;

    /**
     * Правила валидации входных параметров редактирования доски.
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
                new MaxLengthValidator(150),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка прав доступа владельца к доске.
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
     * Выполнение полезной нагрузки: обновление полей доски в БД.
     *
     * @return ResponseModelInterface Модель ответа с обновленной доской.
     */
    public function execute(): ResponseModelInterface
    {
        $this->board->title = trim((string) $this->getParam('title', ''));

        if ($this->getParam('is_public') !== null) {
            $this->board->is_public = (bool) $this->getParam('is_public');
        }

        $this->board->save();
        $this->board->refresh();

        return new SuccessResponseModel(
            'Доска обновлена успешно.',
            ['board' => $this->board->toArray()]
        );
    }
}
