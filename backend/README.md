# Backend ИМЮ.РФ

Python 3.13+, FastAPI, SQLAlchemy 2, MySQL 8.4, Pydantic 2. Базовый API для будущего личного кабинета. Frontend подключён к API: регистрация, вход, профиль и личный кабинет заявителя.

## Запуск через Docker

### Render Web Service и отдельный Static Site

В Render создайте **Web Service** из репозитория `Ohgodd/-.-`, ветка `main`: **Language Docker**, **Root Directory `backend`**, **Dockerfile Path `./Dockerfile`**, **Docker Build Context `.`**. **Docker Command** оставьте пустым. Образ применяет миграции, затем запускает Uvicorn на `$PORT` (локально — 8000). **Health Check Path:** `/api/v1/health/ready`.

База должна быть доступна Render по сети. Для бесплатного демо подходит TiDB Cloud Starter в режиме **MySQL-compatible**. Создайте базу `imyu`, затем возьмите параметры из **Connect**. Реальные миграции и подключение нужно проверить на созданном экземпляре; локальные проверки используют MySQL/SQLite.

В **Environment** backend задайте:

| Переменная | Значение |
| --- | --- |
| `MYSQL_HOST` | Host из Connect |
| `MYSQL_PORT` | Port из Connect |
| `MYSQL_DATABASE` | `imyu` или точное имя созданной базы |
| `MYSQL_USER` | Username из Connect, целиком |
| `MYSQL_PASSWORD` | Пароль базы |
| `MYSQL_SSL` | `true` для TiDB Cloud: TLS с проверкой сертификата и имени сервера |
| `JWT_SECRET` | Постоянный случайный ключ от 32 символов |
| `CORS_ORIGINS` | `["https://xn--h1ai8c.xn--p1ai","https://www.xn--h1ai8c.xn--p1ai","https://ngptylpj5g.onrender.com"]` |

Если адрес Static Site отличается, замените его в `CORS_ORIGINS`. Адреса должны быть без завершающего `/`. Не указывайте `DATABASE_URL` одновременно с `MYSQL_*`: URL имеет приоритет. Секрет JWT можно сгенерировать локально: `python -c "import secrets; print(secrets.token_urlsafe(48))"`; результат храните только в Environment.

В **Environment Static Site** добавьте `VITE_API_BASE_URL=https://АДРЕС-BACKEND.onrender.com/api/v1`, затем пересоберите frontend через Deploy: Vite подставляет адрес при сборке. Отдельный поддомен для API необязателен. После запуска проверяйте `/api/v1/health/ready` и `/docs` у backend, затем регистрацию и загрузку файла на frontend.

Файлы остаются в БД как BLOB, до **5 МиБ** каждый; общий ограничитель роста хранилища сохраняется. Docker задаёт доступный каталог `/app` для проверки квоты. Диск Render для вложений не нужен. Free Web Service может засыпать при простое; долговечную MySQL в нём размещать нельзя. Локальные записи и файлы из Docker volume автоматически не переносятся в новую облачную базу.

Источники: [Docker на Render](https://render.com/docs/docker), [TiDB Starter](https://docs.pingcap.com/tidbcloud/serverless-faqs/), [ограничения размера записи](https://docs.pingcap.com/tidbcloud/transaction-overview/).

### Локальный запуск

Из корня проекта, при запущенном Docker Desktop в режиме Linux containers:

```powershell
Copy-Item backend/.env.example backend/.env
# Замените пароли MySQL и задайте JWT_SECRET. Не перезаписывайте настроенный .env.
python -c "import secrets; print(secrets.token_urlsafe(48))"
# Запишите полученную строку в JWT_SECRET в backend/.env.
docker compose --env-file backend/.env up --build -d
docker compose --env-file backend/.env logs -f api
```

API: http://127.0.0.1:18000. Swagger UI: http://127.0.0.1:18000/docs. OpenAPI: http://127.0.0.1:18000/openapi.json.

MySQL и API доступны с хоста только через loopback. Данные БД сохраняются в volume `mysql_data`. Остановка `docker compose --env-file backend/.env down` сохраняет данные. Переменные `MYSQL_*` создают пользователя/БД только при первом запуске с пустым volume: изменение пароля в `.env` не меняет пароль существующего пользователя MySQL.

## Локальная разработка на Windows

Из корня проекта:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
Copy-Item backend/.env.example backend/.env
# Настройте MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD и JWT_SECRET (см. выше).
docker compose --env-file backend/.env up -d mysql
Set-Location backend
.venv/Scripts/python.exe -m alembic upgrade head
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 18000
```

Если MySQL уже установлен, контейнер не нужен: задайте `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` для существующей БД и примените миграции. Пользователю БД нужны права создания таблиц и индексов при миграциях. Таблицы не создаются автоматически при импорте или старте приложения.

Конфигурация читается из `backend/.env` независимо от рабочей директории. Переменные окружения имеют приоритет. `DATABASE_URL` полностью заменяет `MYSQL_*`; в Compose оставьте его незаданным, чтобы API обращался к сервису `mysql`. `CORS_ORIGINS` — JSON-массив точных адресов frontend. `SESSION_TTL_HOURS` — срок сессии, по умолчанию 24 часа. `JWT_SECRET` обязателен: случайный постоянный ключ не короче 32 символов, одинаковый для всех процессов API. При смене ключа потребуется повторный вход. Локальный .env уже содержит сгенерированный ключ; не публикуйте его.

## API v1

| Метод | Адрес | Назначение |
|---|---|---|
| POST | `/api/v1/auth/register` | Создать аккаунт и сессию, HTTP 201 |
| POST | `/api/v1/auth/login` | Войти по email/паролю |
| POST | `/api/v1/auth/logout` | Отозвать текущую сессию, HTTP 204 |
| GET | `/api/v1/users/me` | Получить свой профиль |
| PATCH | `/api/v1/users/me` | Изменить свой профиль |
| GET | `/api/v1/health/live` | Проверить работу API |
| GET | `/api/v1/health/ready` | Проверить подключение к БД и таблицу пользователей |

Поля запросов — `snake_case`. Пример регистрации:

```json
{
  "first_name": "Анна",
  "last_name": "Иванова",
  "birth_date": "2000-05-12",
  "city": "Москва",
  "email": "anna@example.com",
  "phone": "+7 (999) 123-45-67",
  "password": "Example12345",
  "role": "applicant",
  "telegram": null,
  "contact_method": "email",
  "notifications": {"email": true, "sms": false, "telegram": false},
  "consent_data": true,
  "consent_rules": true
}
```

`role`: `applicant`, `volunteer`, `mentor`. Сейчас это выбранный тип профиля, а не разрешение работать с чужими обращениями. Административных методов и назначения привилегий нет. `contact_method`: `email`, `phone`, `telegram`. Для Telegram-связи или уведомлений обязательно поле `telegram`.

Пароль: 8–128 символов, минимум одна буква и цифра. Email приводится к нижнему регистру. Телефон очищается от оформления; российский префикс `8` для 11 цифр заменяется на `+7`. Email и телефон уникальны. Дата рождения — от 1900-01-01 до сегодняшнего дня. Согласия обязательны, время принятия хранится в UTC.

В ответе регистрации/входа: `access_token`, `token_type: "bearer"`, `expires_in` (секунды) и `user`. Для защищённых методов передавайте `Authorization: Bearer <access_token>`. В Swagger нажмите Authorize и вставьте токен. Ответы с токеном/профилем имеют `Cache-Control: no-store`.

Пример входа и изменения профиля в PowerShell:

```powershell
$body = @{ email = 'anna@example.com'; password = 'Example12345' } | ConvertTo-Json
$auth = Invoke-RestMethod http://127.0.0.1:18000/api/v1/auth/login -Method Post -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($auth.access_token)" }
Invoke-RestMethod http://127.0.0.1:18000/api/v1/users/me -Headers $headers
$patch = @{ city = 'Казань' } | ConvertTo-Json
Invoke-RestMethod http://127.0.0.1:18000/api/v1/users/me -Method Patch -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($patch))
Invoke-RestMethod http://127.0.0.1:18000/api/v1/auth/logout -Method Post -Headers $headers
```

PATCH допускает `first_name`, `last_name`, `city`, `telegram`, `contact_method`, `notifications`. Неотправленные поля сохраняются, `telegram: null` очищает Telegram, если он не используется. Объект `notifications`, если передан, заменяется целиком (для пропущенных флагов используются значения по умолчанию). Роль, email, телефон, пароль и признаки подтверждения этим методом менять нельзя.

Ошибки: 401 — отсутствующая/истёкшая/отозванная сессия или неверные данные входа; 409 — дубликат аккаунта; 422 — неверный запрос; 503 на readiness — недоступная БД или неприменённая миграция. Валидационные ответы не содержат исходные значения полей.

## Хранение и авторизация

- `users`: профиль, Argon2-хеш пароля, настройки уведомлений, время согласий и признаки подтверждения.
- `auth_sessions`: SHA-256-хеш подписанного JWT, пользователь, время создания и истечения. JWT использует HS256 и обязательные `sub`, `jti`, `iat`, `exp`, `iss`, `aud`. Подпись, алгоритм, issuer, audience, срок действия и наличие сессии в БД проверяются на каждом защищённом запросе. JWT в БД не сохраняется; в браузере находится в sessionStorage.
- Сессии проверяются через БД при запросе. Выход удаляет текущую сессию; другие устройства остаются авторизованными. Истёкшие сессии недействительны, фоновая очистка пока не добавлена.
- Email/SMS не отправляются; `email_verified` и `phone_verified` остаются `false`. Демонстрационные коды из frontend удалены; регистрация создаёт реальный аккаунт без имитации подтверждения контактов.
- Восстановление/смена пароля и ограничение частоты входа ещё не реализованы. Уведомления показывают текущий статус обращений; отметок прочтения пока нет. История действий, чат и ответы доступны в карточке обращения.

## Обращения и документы

Обращения хранятся в таблице `applications`, связанной с `users` через `user_id`; это отдельные записи, а не массив строк в профиле. `attachments` хранит метаданные и содержимое документов (MySQL LONGBLOB). Получение списка не загружает бинарное содержимое файлов.

| Метод | Адрес | Назначение |
|---|---|---|
| POST | `/api/v1/applications` | Отправка обращения с файлами |
| GET | `/api/v1/applications` | Свои обращения, поиск и фильтрация |
| GET | `/api/v1/applications/stats` | Счётчики своего кабинета |
| GET | `/api/v1/applications/{id}` | Детали своего обращения |
| GET | `/api/v1/applications/{id}/files/{file_id}` | Приватное скачивание файла |

Эти методы доступны только роли `applicant`; другие роли получают 403. Чужие обращения и файлы возвращают 404. После отправки редактирование/удаление заявителем не предусмотрено.

POST принимает `multipart/form-data`: поле `payload` — JSON-строка со структурой ниже; повторяющееся поле `files` — необязательные документы. В Swagger можно отправить запрос непосредственно из `/docs`.

```json
{
  "title": "Консультация по трудовому договору",
  "topic": "labor",
  "description": "Опишите вашу ситуацию",
  "actions_taken": "Что вы уже предпринимали",
  "consent_data": true
}
```

Темы: `labor`, `consumer`, `documents`, `education`, `other`. Заголовок — 1–100 символов, описание — 1–2000, предпринятые действия — до 500. Согласие обязательно. Владелец, номер `IMU-ГОД-XXXXXXXXXXXX`, дата UTC, статус `accepted` и контактные данные из профиля назначаются сервером. Контакты сохраняются как снимок на момент отправки. Статусы: `accepted` (принято), `in_progress` (в работе), `awaiting_response` (ожидает ответа), `resolved` (решено). На дашборде «В работе» включает принятые и находящиеся в работе обращения. Изменение статуса будет добавлено в рабочем кабинете специалистов.

До 5 файлов, каждый от 1 байта до 5 МБ: PDF, DOC, DOCX, JPG/JPEG/PNG. Проверяется расширение и сигнатура/структура формата; это не антивирусная проверка. Скачивание требует Bearer JWT и проверки владельца, ответ принудительно отдаётся как attachment с `nosniff`. Если любой файл или поля не прошли проверку, обращение не создаётся. Для MySQL нужен `max_allowed_packet` не ниже 64 МБ (стандарт MySQL 8.4).

GET списка принимает `q` (до 100 символов, поиск по названию/номеру/описанию), `status`, `offset` и `limit` (1–100). Ответ: `items`, `total`, `offset`, `limit`. В каждой записи — `id`, `number`, `title`, `topic`, `status`, `submitted_at`, `description`, `actions_taken`, контакты и массив метаданных `attachments`. Номера уникальны и не являются последовательными.

## Миграции и проверки

Из `backend`:

```powershell
.venv/Scripts/python.exe -m alembic upgrade head
.venv/Scripts/python.exe -m alembic revision --autogenerate -m "describe change"
.venv/Scripts/python.exe -m pytest -q
.venv/Scripts/python.exe -m ruff check .
```

Автотесты используют изолированную SQLite in-memory БД и отдельный временный файл для upgrade/downgrade. Рабочая БД — MySQL. Эти тесты не заменяют проверку на MySQL: после запуска контейнеров вызовите `/api/v1/health/ready`, затем пройдите регистрацию → вход → отправку обращения с PDF → список/просмотр/скачивание → выход через Swagger. Миграция `0002` добавляет обращения и файлы, сохраняя существующих пользователей. Старые непрозрачные токены перестают работать после перехода на JWT; войдите снова.

Структура: `config.py` — окружение; `db.py` — движок и сессии SQLAlchemy; `models.py` — таблицы; `schemas.py` — Pydantic; `security.py` и `dependencies.py` — авторизация; `routes.py` — HTTP API; `main.py` — приложение и CORS; `migrations` — Alembic.


### Проверка браузером без MySQL

Только для локальной QA: из `backend` запустите `.venv/Scripts/python.exe -m uvicorn tests.browser_server:app --host 127.0.0.1 --port 18000`, а frontend — `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort` из корня. Этот тестовый API использует изолированную БД SQLite в памяти, не меняет конфигурацию рабочего MySQL и теряет данные после остановки. Он не предназначен для публикации.

Вспомогательный браузерный сценарий: `node artifacts/check-cabinet.cjs` из корня. Для него нужен Playwright в `artifacts/browser-tools` (`npm install --prefix artifacts/browser-tools --no-save --package-lock=false playwright`) и установленный Chromium; путь браузера в сценарии при необходимости обновите. Проверяет регистрацию через интерфейс, все шаги обращения, PDF, обновление страницы, поиск, профиль, выход/вход, статус заявки наставника и мобильную ширину. Скриншоты сохраняются в `artifacts/lk-*.png`.

JPEG и PNG в форме отображаются миниатюрами, включая шаг проверки. В просмотре обращения фотографии вынесены в отдельную галерею с крупным изображением, стрелками, миниатюрами, нижним ползунком и скачиванием. Браузер получает фотографии через защищённый API по JWT и создаёт временные blob-URL, которые освобождаются при уходе со страницы. Документы остаются отдельным списком. Изменение схемы БД для PNG не требуется.


## Общий лимит загрузок

Миграция `0003` фиксирует размер папки проекта, измеренный 3 ноября 2026 года: **289 751 218 байт (276,33 МиБ)**. Допустимый рост — **1 073 741 824 байта (1 ГиБ)**. Значения и счётчик новых вложений хранятся в единственной строке `storage_quota` и не пересоздаются при перезапуске API.

Вложения хранятся в MySQL (Docker volume вне папки проекта), поэтому проверяется сумма `max(0, текущий_размер_папки − исходный_размер) + байты_новых_вложений`. Старые вложения до применения миграции не расходуют новый запас. Без новых вложений порог папки составляет **1 363 493 042 байта**. Дополнительные исходники, зависимости, сборки, логи и артефакты внутри папки тоже учитываются. Ссылки и junctions не обходятся; считаются длины обычных файлов, а не размер выделенных блоков диска. Приватный служебный `backend/.pytest_cache` исключён: он был недоступен при исходном замере и не содержит пользовательских вложений.

Сумма всех файлов запроса проверяется перед сохранением. При превышении сервер возвращает HTTP **507**, не создаёт обращение с файлами и не меняет счётчик. При точном достижении порога последующие загрузки блокируются. Ошибка записи откатывает и обращение, и счётчик. Все процессы API используют `SELECT ... FOR UPDATE` на одной строке MySQL, чтобы параллельные загрузки не перерасходовали лимит. Если размер папки проверить нельзя или миграция не применена, загрузки блокируются с 503.

`GET /api/v1/applications/upload-quota` (JWT заявителя) возвращает `uploads_allowed`, `remaining_bytes`, `growth_limit_bytes`. Форма проверяет статус при открытии шага с файлами и каждые 30 секунд; окончательная проверка всегда на сервере при отправке. Просмотр, скачивание и отправка обращения без вложений остаются доступны.

Локально корень проекта определяется автоматически; при необходимости задайте `STORAGE_PROJECT_ROOT`. Docker Compose монтирует папку проекта в `/project` только для чтения и задаёт эту переменную. Для применения к запущенному проекту: `docker compose --env-file backend/.env up -d --build --no-deps api`. Не удаляйте строку квоты и не откатывайте миграцию: это удалит историю расхода бюджета.


## Регистрация волонтёра и рассмотрение заявки

В `/register` выбор роли «Волонтёр» переключает существующую форму на четыре шага: личные данные и доступ к аккаунту → образование → мотивация → проверка и отправка. Оформление остаётся в регистрационном интерфейсе. Кнопка «Сохранить черновик» сохраняет текстовые поля в sessionStorage текущей вкладки; пароль и файл не сохраняются. Восстановление выполняется отдельной кнопкой на первом шаге.

`POST /api/v1/auth/register-volunteer` принимает multipart: `payload` — JSON с общими полями регистрации, `role: "volunteer"`, обязательным `telegram` и объектом `volunteer`; `proof` — необязательный PDF/JPG/PNG до 5 МБ. Подтверждение обучения можно также указать HTTP(S)-ссылкой. Файл хранится приватно в MySQL и расходует общий бюджет вложений. Аккаунт, анкета и резерв квоты записываются одной транзакцией. При ошибке регистрации файл и резерв не остаются в БД. JSON-метод `/auth/register` тоже требует анкету для роли volunteer, создать волонтёра без неё нельзя.

Поля `volunteer`: `institution`, `faculty`, `specialty`, `course` (1–6 или graduate), `study_form` (full_time/part_time/correspondence), `education_level` (higher/bachelor/specialist/master/college/postgraduate), `admission_year`, `graduation_year`, необязательные `student_id_url` и `education_experience` (500 символов), `motivation` (1–1000), `experience` (до 1000), `interests` (хотя бы одно: consultations/education/events/documents/media), `weekly_hours` (under_5/5_10/10_20/over_20), `participation_format` (online/offline/hybrid), `additional_info` (до 500).

Миграция `0004` добавляет `volunteer_profiles`. Состояния заявки: **pending** («На рассмотрении»), **approved** («Заявка одобрена»), **rejected** («Заявка отклонена»). Новая заявка всегда pending, автоматического одобрения нет. Старые аккаунты волонтёров сохраняются и получают pending с пустой анкетой. `GET /users/me` и ответы входа/регистрации включают `volunteer_profile`: анкету, статус, даты решения и комментарий, метаданные подтверждения. Двоичное содержимое не включается. `GET /volunteers/me/proof` скачивает только подтверждение текущего пользователя по JWT.

До одобрения доступны профиль и статус заявки в `/dashboard`. Пока заявка на рассмотрении, статус обновляется с сервера раз в минуту; также при возвращении к окну и перезагрузке страницы. После одобрения открываются очередь и рабочие разделы волонтёра. Наставнику доступны анкета, статус заявки и профиль; рабочие функции готовятся. Статус одобрения нельзя изменить через публичные PATCH/POST-запросы или поля анкеты.

Одобрение выполняется **на сервере**, из корня проекта:

```powershell
docker compose --env-file backend/.env exec api python -m app.volunteer_review --email anna@example.com --status approved
```

Отклонение с комментарием, который увидит заявитель:

```powershell
docker compose --env-file backend/.env exec api python -m app.volunteer_review --email anna@example.com --status rejected --note "Пожалуйста, уточните образование"
```

Возврат на рассмотрение — та же команда с `--status pending`. Для backend без Docker запускайте `.venv/Scripts/python.exe -m app.volunteer_review ...` из `backend`. Административного HTTP-метода пока нет: доступ к команде означает доступ к серверу. Команда не изменяет статус других ролей и не выдаёт заявителю разрешения работать с чужими обращениями.

Проверка интерфейса на изолированном тестовом API: `node artifacts/check-volunteer.cjs`. Скриншоты находятся в `artifacts/volunteer-*.png`.

## Работа одобренного волонтёра

Миграция `0005` добавляет назначение волонтёра, версии черновика, отправленный ответ, сообщения с вложениями и историю обращения. Существующие обращения и файлы сохраняются.

В интерфейсе одобренному волонтёру открываются главная, «Мои обращения» и «Доступные обращения». Из общей очереди можно прочитать вопрос и исходные документы, затем взять обращение. Приём атомарный: конкурентный запрос другого волонтёра получает 409. Чужая назначенная заявка, её переписка и вложения недоступны. Если одобрение отозвано, рабочие методы перестают пропускать волонтёра.

Рабочие методы с JWT одобренного волонтёра:

- `GET /api/v1/volunteer/applications?scope=mine|available` — список с `q`, `topic`, `status`, `sort=newest|oldest`, `limit`, `offset`.
- `GET /api/v1/volunteer/applications/stats` — статистика своих обращений и свободной очереди.
- `POST /api/v1/volunteer/applications/{id}/claim` — взять свободное обращение.
- `GET/PATCH /api/v1/volunteer/applications/{id}/draft` — приватный черновик, PATCH принимает `{text, version}`. Версия защищает от перезаписи из другой вкладки.
- `POST /api/v1/volunteer/applications/{id}/prepare` — `{version}` переводит сохранённый ответ в `answer_ready`.
- `POST /api/v1/volunteer/applications/{id}/send` — multipart `version` и необязательные `files`; публикует ответ в карточке и чате, переводит обращение в `resolved`. Повторная отправка и изменение отправленного ответа запрещены. Дополнения доступны через чат.

Общие методы доступны только заявителю этого обращения и назначенному одобренному волонтёру:

- `GET /api/v1/applications/{id}/messages` — последние 50 сообщений; `before={message_id}` и `limit` позволяют читать раннюю переписку.
- `POST /api/v1/applications/{id}/messages` — multipart `text`, `kind=message|clarification`, необязательные `files`. Уточнение может запросить только волонтёр: статус становится `awaiting_response`. Ответ заявителя возвращает `in_progress`. Обычные сообщения доступны и после завершения.
- `GET /api/v1/applications/{id}/history` — история действий; черновик в неё не попадает.
- `GET /api/v1/applications/{id}/files/{file_id}` — приватное скачивание исходных файлов, файлов чата и ответа.

В чат и готовый ответ можно приложить до 10 файлов по 5 МБ: PDF, DOC, DOCX, JPG/JPEG, PNG. Проверяются сигнатуры, размер и общая квота проекта; при отказе сообщение/ответ и резерв квоты не сохраняются. Файлы чата хранятся отдельно от исходных вложений обращения. Финальный ответ — обычный текст до 20 000 символов, без исполнения HTML. Письма и SMS не рассылаются.

Открытая карточка и чат обновляются раз в 10 секунд, очередь и главная волонтёра — раз в 30 секунд; фоновые вкладки пропускают эти обновления. `/users/me` автоматически опрашивается раз в минуту только у ожидающего одобрения волонтёра, а также при возврате в окно. Проверка полного сценария с двумя сессиями: `QA_SEED_WORK=1` у изолированного `tests.browser_server`, затем `node artifacts/check-work.cjs`. Тестовый аккаунт создаётся только этим тестовым сервером; рабочий `app.main` его не создаёт.

## Регистрация наставника

При выборе «Наставник» на `/register` открывается та же форма, что у волонтёра, с пятью шагами: личные данные, образование, профессиональный опыт, мотивация, проверка и отправка. Курса и ожидаемого года окончания в анкете наставника нет. Демо-коды почты и телефона — `123456`; настоящая доставка не подключена.

`POST /api/v1/auth/register-mentor`: multipart `payload` (JSON с общими данными, `role: "mentor"`, Telegram и объектом `mentor`) и необязательный `proof` (PDF/JPG/PNG, до 5 МБ). Можно отправить тот же JSON через `/auth/register`. Образование и мотивация соответствуют анкете волонтёра, но вместо `student_id_url` используется `qualification_url`, а `course` и `graduation_year` не принимаются.

Дополнительные поля `mentor`: `workplaces` (1–10 мест работы), `legal_experience`, `specializations` (непустой список), необязательные `mentoring_experience` и `professional_url`. Каждое место работы: `organization`, `position`, `start_month` (YYYY-MM), `end_month` (YYYY-MM или null), `current`, необязательные `duties`. Для текущего места `end_month=null`; для завершённого дата окончания обязательна. Будущие и обратные периоды отклоняются. Специализации: labor, civil, family, housing, consumer, administrative, criminal, other; стаж: under_1, 1_3, 3_5, 5_10, over_10.

`UserRead.mentor_profile` содержит анкету, серверный статус и метаданные подтверждения. `GET /api/v1/mentors/me/proof` скачивает только свой документ. Аккаунт, анкета, файл и резерв квоты сохраняются атомарно. Миграция `0006` создаёт отдельную таблицу `mentor_profiles` и добавляет старым наставникам статус pending без изменения аккаунтов.

Новые заявки всегда pending. Решение принимается только на сервере:

```powershell
docker compose --env-file backend/.env exec api python -m app.mentor_review --email mentor@example.com --status approved
```

Также доступны `--status rejected|pending` и `--note "Комментарий"`. Публичный API не позволяет менять роль или статус рассмотрения. Даже одобренный наставник не получает рабочих разрешений волонтёра. В ЛК сейчас доступны статус, анкета и профиль.

Проверка интерфейса: `node artifacts/check-mentor.cjs` при запущенном изолированном `tests.browser_server` на 18001 и Vite с `API_PROXY_TARGET=http://127.0.0.1:18001` на 5175.
