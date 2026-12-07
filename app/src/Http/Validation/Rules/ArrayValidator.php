<?php

declare(strict_types=1);

namespace App\Http\Validation\Rules;

use App\Http\Validation\ValidatorInterface;

/**
 * Параметр-валидатор массива (ArrayParameter).
 *
 * Проверяет, что переданное значение является массивом и, при необходимости, не пустым.
 */
final class ArrayValidator implements ValidatorInterface
{
    private bool $allowEmpty;

    /**
     * Конструктор валидатора массива.
     *
     * @param  bool  $allowEmpty  Разрешать ли пустой массив (по умолчанию false).
     */
    public function __construct(bool $allowEmpty = false)
    {
        $this->allowEmpty = $allowEmpty;
    }

    /**
     * Проверяет, что значение является массивом (и не пустым, если $allowEmpty === false).
     *
     * @param  mixed  $value  Значение проверяемого параметра.
     * @param  string  $field  Имя проверяемого поля.
     * @return bool True, если значение корректный массив.
     */
    public function validate(mixed $value, string $field): bool
    {
        if (! is_array($value)) {
            return false;
        }

        if (! $this->allowEmpty && count($value) === 0) {
            return false;
        }

        return true;
    }

    /**
     * Возвращает текст ошибки при невалидном массиве.
     *
     * @param  string  $field  Имя проверяемого поля.
     * @return string Сообщение об ошибке.
     */
    public function getErrorMessage(string $field): string
    {
        if ($this->allowEmpty) {
            return "Поле [{$field}] должно быть массивом.";
        }

        return "Поле [{$field}] должно быть непустым массивом.";
    }
}
