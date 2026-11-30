<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Request;
use App\Http\Requests\Board\CreateBoardRequest;
use App\Http\Requests\Board\DeleteBoardRequest;
use App\Http\Requests\Board\EditBoardRequest;
use App\Http\Requests\User\LoginRequest;
use App\Http\Requests\User\LogoutRequest;
use App\Http\Requests\User\RegisterRequest;
use App\Http\Response;
use App\Http\Responses\ResponseModelInterface;
use App\Models\Board;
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
            'Доска не найдена или нет прав доступа.', 'Колонка не найдена или нет прав доступа.' => 404,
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
     * Получение колонок доски.
     * Спецификация: Get, Authorized, board_id.
     *
     * @param  Request  $request  Входящий HTTP-запрос с [board_id].
     * @return Response Список колонок выбранной доски.
     */
    public function boardColumnsAction(Request $request): Response
    {
        $user = $this->userSessionAuth->authorizeFromSession();
        if ($user === null) {
            return $this->json(['error' => 'Unauthorized'], 401);
        }

        $boardId = (int) ($request->query('board_id') ?? $request->param('board_id', 0));
        $board = Board::where('board_id', $boardId)
            ->where('owner_user_id', $user->user_id)
            ->first();

        if ($board === null) {
            return $this->json(['error' => 'Доска не найдена'], 404);
        }

        $columns = $board->columns()->orderBy('ordinal_position', 'asc')->get();

        return $this->json([
            'success' => true,
            'board_id' => $boardId,
            'columns' => $columns,
        ]);
    }
}
