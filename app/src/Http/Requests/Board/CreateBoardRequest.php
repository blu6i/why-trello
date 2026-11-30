<?php

declare(strict_types=1);

namespace App\Http\Requests\Board;

use App\Http\Requests\AbstractRequest;
use App\Http\Responses\ResponseModelInterface;
use App\Http\Responses\SuccessResponseModel;
use App\Http\Validation\Rules\MaxLengthValidator;
use App\Http\Validation\Rules\RequiredValidator;
use App\Http\Validation\Rules\StringValidator;
use App\Models\Board;

/**
 * Класс запроса на создание новой доски.
 */
final class CreateBoardRequest extends AbstractRequest
{
    /**
     * Правила валидации входных параметров создания доски.
     *
     * @return array<string, mixed> Набор параметров-валидаторов.
     */
    protected function rules(): array
    {
        return [
            'title' => [
                new RequiredValidator,
                new StringValidator,
                new MaxLengthValidator(150),
            ],
        ];
    }

    /**
     * Валидация бизнес-логики: проверка авторизации пользователя.
     *
     * @return bool True, если пользователь авторизован.
     */
    public function validateLogic(): bool
    {
        if ($this->user === null) {
            $this->errors['logic'] = 'Необходима авторизация.';

            return false;
        }

        return true;
    }

    /**
     * Выполнение полезной нагрузки: создание доски в БД.
     *
     * @return ResponseModelInterface Модель ответа с созданной доской.
     */
    public function execute(): ResponseModelInterface
    {
        $title = trim((string) $this->getParam('title', ''));
        $isPublic = (bool) $this->getParam('is_public', false);

        $board = Board::create([
            'owner_user_id' => $this->user->user_id,
            'title' => $title,
            'is_public' => $isPublic,
        ]);

        // Перезагружаем модель из БД для получения сгенерированных timestamp-полей
        $board->refresh();

        return new SuccessResponseModel(
            'Доска создана успешно.',
            ['board' => $board->toArray()],
            201
        );
    }
}
