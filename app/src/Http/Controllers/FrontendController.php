<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Request;
use App\Http\Requests\Board\CreateBoardRequest;
use App\Http\Requests\Board\DeleteBoardRequest;
use App\Http\Requests\Board\EditBoardRequest;
use App\Http\Requests\BoardColumn\CreateBoardColumnRequest;
use App\Http\Requests\BoardColumn\DeleteBoardColumnRequest;
use App\Http\Requests\BoardColumn\EditBoardColumnRequest;
use App\Http\Requests\BoardColumn\MoveBoardColumnRequest;
use App\Http\Requests\Card\CreateCardRequest;
use App\Http\Requests\Card\DeleteCardRequest;
use App\Http\Requests\Card\EditCardRequest;
use App\Http\Requests\Card\OrderColumnCardsRequest;
use App\Http\Requests\User\LoginRequest;
use App\Http\Requests\User\LogoutRequest;
use App\Http\Requests\User\RegisterRequest;
use App\Http\Response;
use App\Http\Responses\ResponseModelInterface;
use App\Models\Board;
use App\Models\Card;
use App\Security\Csrf;
use App\Security\UserSessionAuth;
use Illuminate\Database\Capsule\Manager as Capsule;
use Throwable;

/**
 * Фронтенд-контроллер приложения (FrontendController).
 *
 * Обрабатывает пользовательские действия:
 * - Регистрацию, авторизацию и разлогин пользователя через специализированные классы запросов.
 * - Заготовки действий для досок и колонок в соответствии со спецификацией проекта.
 */
class FrontendController extends AbstractController
{
    /** @var UserSessionAuth Сервис авторизации пользователя из сессии */
    protected UserSessionAuth $userSessionAuth;

    /**
     * Конструктор контроллера с инициализацией сервиса авторизации.
     *
     * @param  UserSessionAuth|null  $userSessionAuth  Сервис аутентификации.
     */
    public function __construct(?UserSessionAuth $userSessionAuth = null)
    {
        $this->userSessionAuth = $userSessionAuth ?? new UserSessionAuth;
    }

    /**
     * Главная страница интерфейса приложения.
     *
     * @param  Request  $request  Входящий HTTP-запрос.
     * @return Response HTTP-ответ с отрендеренным шаблоном home.
     */
    public function indexAction(Request $request): Response
    {
        $currentUser = $this->userSessionAuth->authorizeFromSession();

        $dbVersion = null;
        $dbError = null;

        try {
            $dbVersion = (string) Capsule::connection()->selectOne('SELECT version()')->version;
        } catch (Throwable $e) {
            $dbError = $e->getMessage();
        }

        $flashSuccess = $this->getFlash('success');
        $flashError = $this->getFlash('error');

        if ($request->query('logged_out') === '1') {
            $flashSuccess = 'Вы успешно вышли из системы. Сессионная кука удалена.';
        }

        return $this->render('home', [
            'currentUser' => $currentUser,
            'csrfToken' => Csrf::token(),
            'flashSuccess' => $flashSuccess,
            'flashError' => $flashError,
            'phpVersion' => PHP_VERSION,
            'hasPdoPgsql' => extension_loaded('pdo_pgsql'),
            'hostname' => gethostname(),
            'dbVersion' => $dbVersion,
            'dbError' => $dbError,
        ]);
    }

    /**
     * Действие регистрации нового пользователя.
     *
     * @param  Request  $request  Входящий HTTP-запрос с параметрами [name, email, password].
     * @return Response HTTP-ответ (JSON или редирект с Flash-сообщением).
     */
    public function registerAction(Request $request): Response
    {
        $registerRequest = new RegisterRequest($request, $this->userSessionAuth->authorizeFromSession());
        $registerRequest->setAuth($this->userSessionAuth);

        $responseModel = $registerRequest->handle();

        if ($responseModel->isSuccess()) {
            Csrf::rotate();
        }

        if ($request->isJson()) {
            return $this->apiResponseFromModel($responseModel);
        }

        if ($responseModel->isSuccess()) {
            $this->flash('success', $responseModel->getMessage());
        } else {
            $this->flash('error', $responseModel->getMessage());
        }

        return $this->redirect('/', 303);
    }

    /**
     * Действие авторизации (входа в систему) пользователя.
     *
     * @param  Request  $request  Входящий HTTP-запрос с учетными данными [email, password].
     * @return Response HTTP-ответ (JSON или редирект с Flash-сообщением).
     */
    public function loginAction(Request $request): Response
    {
        $loginRequest = new LoginRequest($request, $this->userSessionAuth->authorizeFromSession());
        $loginRequest->setAuth($this->userSessionAuth);

        $responseModel = $loginRequest->handle();

        if ($responseModel->isSuccess()) {
            Csrf::rotate();
        }

        if ($request->isJson()) {
            return $this->apiResponseFromModel($responseModel);
        }

        if ($responseModel->isSuccess()) {
            $this->flash('success', $responseModel->getMessage());
        } else {
            $this->flash('error', $responseModel->getMessage());
        }

        return $this->redirect('/', 303);
    }

    /**
     * Действие разлогина (выхода) пользователя из системы.
     *
     * @param  Request  $request  Входящий HTTP-запрос.
     * @return Response HTTP-ответ (JSON или редирект с флагом logged_out).
     */
    public function logoutAction(Request $request): Response
    {
        $logoutRequest = new LogoutRequest($request, $this->userSessionAuth->authorizeFromSession());
        $logoutRequest->setAuth($this->userSessionAuth);

        $responseModel = $logoutRequest->handle();

        if ($request->isJson()) {
            return $this->apiResponseFromModel($responseModel);
        }

        return $this->redirect('/?logged_out=1', 303);
    }

    /**
     * Получение текущего авторизованного пользователя из сессии (для React SPA).
     *
     * @param  Request  $request  Входящий HTTP-запрос.
     * @return Response JSON-конверт с данными пользователя или ошибкой 400 для гостя.
     */
    public function userAction(Request $request): Response
    {
        $user = $this->userSessionAuth->authorizeFromSession();

        if ($user === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Unauthorized',
            ], 400);
        }

        return $this->json([
            'is_successful' => true,
            'time' => date(DATE_ATOM),
            'user_id' => $user->user_id,
            'email' => $user->email,
            'name' => $user->name,
            'created_datetime' => (string) $user->created_datetime,
            'updated_datetime' => $user->updated_datetime !== null ? (string) $user->updated_datetime : null,
        ]);
    }

    /**
     * Преобразование ResponseModelInterface в формат JSON-конверта (is_successful / time) для SPA.
     *
     * @param  ResponseModelInterface  $model  Модель ответа после выполнения запроса.
     * @return Response HTTP JSON-ответ.
     */
    private function apiResponseFromModel(ResponseModelInterface $model): Response
    {
        if ($model->isSuccess()) {
            $data = is_array($model->getData()) ? $model->getData() : [];
            $user = $this->userSessionAuth->authorizeFromSession();

            if ($user !== null && isset($data['user_id'])) {
                $data['created_datetime'] = (string) $user->created_datetime;
                $data['updated_datetime'] = $user->updated_datetime !== null ? (string) $user->updated_datetime : null;
            }

            return $this->json(
                array_merge([
                    'is_successful' => true,
                    'time' => date(DATE_ATOM),
                ], $data),
                $model->getStatusCode()
            );
        }

        $errors = $model->getErrors();
        $logicError = is_string($errors['logic'] ?? null) ? $errors['logic'] : $model->getMessage();

        $errorCode = match ($logicError) {
            'Пользователь с таким Email уже зарегистрирован.' => 'User already exists',
            'Неверный Email или пароль.' => 'User authorization error',
            default => $logicError,
        };

        $statusCode = match ($logicError) {
            'Необходима авторизация.' => 401,
            'Доска не найдена или нет прав доступа.',
            'Колонка не найдена или нет прав доступа.',
            'Колонка не найдена на этой доске.',
            'Карточка не найдена на этой доске.' => 404,
            default => $model->getStatusCode(),
        };

        $payload = [
            'is_successful' => false,
            'time' => date(DATE_ATOM),
            'error' => $errorCode,
        ];

        if (isset($errors['parameters']) && is_array($errors['parameters']) && count($errors['parameters']) > 0) {
            $payload['parameter_errors'] = $errors['parameters'];
        }

        return $this->json($payload, $statusCode);
    }

    // =========================================================================
    // Методы CRUD для досок (Board)
    // =========================================================================

    /**
     * Получение списка доступных досок авторизованного пользователя.
     * Спецификация: GET, Authorized -> boards => [board-1, board-2, ...].
     *
     * @param  Request  $request  Входящий HTTP-запрос.
     * @return Response JSON-конверт со списком досок пользователя.
     */
    public function boardsAction(Request $request): Response
    {
        $user = $this->userSessionAuth->authorizeFromSession();
        if ($user === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Unauthorized',
            ], 401);
        }

        $boards = Board::where('owner_user_id', $user->user_id)
            ->orderBy('board_id', 'desc')
            ->get()
            ->toArray();

        return $this->json([
            'is_successful' => true,
            'time' => date(DATE_ATOM),
            'boards' => $boards,
        ]);
    }

    /**
     * Псевдоним получения списка досок (совместимость с boardListAction).
     *
     * @param  Request  $request  Входящий HTTP-запрос.
     * @return Response JSON-конверт со списком досок.
     */
    public function boardListAction(Request $request): Response
    {
        return $this->boardsAction($request);
    }

    /**
     * Создание новой доски авторизованного пользователя.
     * Спецификация: POST, Authorized -> [board].
     *
     * @param  Request  $request  Входящий HTTP-запрос с полями [title, is_public?].
     * @return Response JSON-конверт с созданной доской.
     */
    public function createBoardAction(Request $request): Response
    {
        $createRequest = new CreateBoardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($createRequest->handle());
    }

    /**
     * Редактирование существующей доски пользователя.
     * Спецификация: POST, Authorized -> [board].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, title, is_public?].
     * @return Response JSON-конверт с обновленной доской.
     */
    public function editBoardAction(Request $request): Response
    {
        $editRequest = new EditBoardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($editRequest->handle());
    }

    /**
     * Удаление доски пользователя.
     * Спецификация: POST / DELETE, Authorized -> [].
     *
     * @param  Request  $request  Входящий HTTP-запрос с параметром [board_id].
     * @return Response JSON-конверт с результатом удаления.
     */
    public function deleteBoardAction(Request $request): Response
    {
        $deleteRequest = new DeleteBoardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($deleteRequest->handle());
    }

    /**
     * Получение колонок доски авторизованного пользователя.
     * Спецификация: GET, Authorized, board_id -> board_columns => [col-1, col-2, ...].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id].
     * @return Response JSON-конверт со списком колонок выбранной доски.
     */
    public function boardColumnsAction(Request $request): Response
    {
        $user = $this->userSessionAuth->authorizeFromSession();
        if ($user === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Unauthorized',
            ], 401);
        }

        $boardId = (int) ($request->param('board_id') ?? $request->query('board_id') ?? 0);
        if ($boardId <= 0) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Некорректный идентификатор доски.',
            ], 422);
        }

        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $user->user_id)
            ->first();

        if ($board === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Доска не найдена или нет прав доступа.',
            ], 404);
        }

        $columns = $board->columns()
            ->orderBy('ordinal_position', 'asc')
            ->orderBy('column_id', 'asc')
            ->get()
            ->toArray();

        return $this->json([
            'is_successful' => true,
            'time' => date(DATE_ATOM),
            'board' => $board->toArray(),
            'board_columns' => $columns,
        ]);
    }

    /**
     * Создание новой колонки на доске.
     * Спецификация: POST, Authorized, board_id + fields -> [board_column].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, title, color?].
     * @return Response JSON-конверт с созданной колонкой.
     */
    public function createBoardColumnAction(Request $request): Response
    {
        $createRequest = new CreateBoardColumnRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($createRequest->handle());
    }

    /**
     * Редактирование колонки на доске.
     * Спецификация: POST, Authorized, board_id + column_id + fields -> [board_column].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, column_id, title, color?].
     * @return Response JSON-конверт с обновленной колонкой.
     */
    public function editBoardColumnAction(Request $request): Response
    {
        $editRequest = new EditBoardColumnRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($editRequest->handle());
    }

    /**
     * Удаление колонки с доски.
     * Спецификация: POST, Authorized, board_id + column_id -> [].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, column_id].
     * @return Response JSON-конверт с результатом удаления.
     */
    public function deleteBoardColumnAction(Request $request): Response
    {
        $deleteRequest = new DeleteBoardColumnRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($deleteRequest->handle());
    }

    /**
     * Перемещение колонки влево или вправо на доске (move left / right).
     * Спецификация: POST, Authorized, board_id + column_id + direction -> [board_columns].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, column_id, direction].
     * @return Response JSON-конверт с обновленным порядком колонок.
     */
    public function moveBoardColumnAction(Request $request): Response
    {
        $moveRequest = new MoveBoardColumnRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($moveRequest->handle());
    }

    // =========================================================================
    // Методы CRUD и сортировки для карточек (Card)
    // =========================================================================

    /**
     * Получение всех карточек доски авторизованного пользователя.
     * Спецификация: GET, Authorized, board_id -> cards => [card-1, card-2, ...].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id].
     * @return Response JSON-конверт со списком карточек доски.
     */
    public function cardsAction(Request $request): Response
    {
        $user = $this->userSessionAuth->authorizeFromSession();
        if ($user === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Unauthorized',
            ], 401);
        }

        $boardId = (int) ($request->param('board_id') ?? $request->query('board_id') ?? 0);
        if ($boardId <= 0) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Некорректный идентификатор доски.',
            ], 422);
        }

        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $user->user_id)
            ->first();

        if ($board === null) {
            return $this->json([
                'is_successful' => false,
                'time' => date(DATE_ATOM),
                'error' => 'Доска не найдена или нет прав доступа.',
            ], 404);
        }

        $cards = Card::where('board_id', $board->board_id)
            ->orderBy('sort_index', 'asc')
            ->orderBy('card_id', 'asc')
            ->get()
            ->toArray();

        return $this->json([
            'is_successful' => true,
            'time' => date(DATE_ATOM),
            'cards' => $cards,
        ]);
    }

    /**
     * Создание новой карточки в колонке доски.
     * Спецификация: POST, Authorized -> [card].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, column_id, title, content?, color?, sort_index?, is_archived?].
     * @return Response JSON-конверт с созданной карточкой.
     */
    public function createCardAction(Request $request): Response
    {
        $createRequest = new CreateCardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($createRequest->handle());
    }

    /**
     * Редактирование карточки доски.
     * Спецификация: POST, Authorized -> [card].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [card_id, board_id, column_id, title, content?, color?, sort_index?, is_archived?].
     * @return Response JSON-конверт с обновленной карточкой.
     */
    public function editCardAction(Request $request): Response
    {
        $editRequest = new EditCardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($editRequest->handle());
    }

    /**
     * Удаление карточки с доски.
     * Спецификация: POST, Authorized, board_id + card_id -> [].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, card_id].
     * @return Response JSON-конверт с результатом удаления.
     */
    public function deleteCardAction(Request $request): Response
    {
        $deleteRequest = new DeleteCardRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($deleteRequest->handle());
    }

    /**
     * Массовое обновление порядка карточек внутри колонки (транзакционно).
     * Спецификация: POST, Authorized, board_id + column_id + orders[card_id => sort_index] -> [cards].
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id, column_id, orders].
     * @return Response JSON-конверт с отсортированными карточками колонки.
     */
    public function orderColumnCardsAction(Request $request): Response
    {
        $orderRequest = new OrderColumnCardsRequest($request, $this->userSessionAuth->authorizeFromSession());

        return $this->apiResponseFromModel($orderRequest->handle());
    }
}
