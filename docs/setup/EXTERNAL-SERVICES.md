# Настройка внешних сервисов

Инструкция по настройке внешних сервисов для проекта `fitapp-agents`.

## 1. Notion

### Создание интеграции и получение NOTION_API_KEY

1. Перейдите на [https://www.notion.so/my-integrations](https://www.notion.so/my-integrations).
2. Нажмите кнопку **"New integration"**.
3. Введите имя интеграции (например, `FitApp Agents`).
4. Выберите workspace, в котором будет работать интеграция.
5. Нажмите **"Submit"**.
6. Скопируйте **"Internal Integration Secret"** — это ваш `NOTION_API_KEY`.

### Создание базы данных "Доска агентов"

1. Создайте новую страницу в Notion.
2. Введите `/database` и выберите **"Database - Inline"**.
3. Назовите базу данных **"Доска агентов"**.
4. Настройте следующие свойства (Properties):

| Имя свойства  | Тип (Type)   | Опции (для Select/Multi-select)                                                                        |
| :------------ | :----------- | :----------------------------------------------------------------------------------------------------- |
| **Title**     | Title        | —                                                                                                      |
| **Type**      | Select       | `research`, `feature-list`, `ux-brief`, `backlog`, `task`                                              |
| **Status**    | Select       | `published`, `in-review`, `approved`, `rejected`, `needs-revision`                                     |
| **Author**    | Select       | `coordinator`, `market-scout`, `product-analyst`, `ux-advisor`, `prioritizer`, `critic`, `task-writer` |
| **Reviewers** | Multi-select | `coordinator`, `market-scout`, `product-analyst`, `ux-advisor`, `prioritizer`, `critic`, `task-writer` |
| **CreatedAt** | Date         | —                                                                                                      |
| **UpdatedAt** | Date         | —                                                                                                      |

### Получение NOTION_DATABASE_ID

1. Откройте созданную базу данных как полную страницу (Open as full page).
2. Посмотрите на URL в браузере. Он будет выглядеть так:
   `https://www.notion.so/myworkspace/a8aec43384f447ed84390e8e42c2e089?v=...`
3. Часть URL между `myworkspace/` и `?v=` (в примере: `a8aec43384f447ed84390e8e42c2e089`) — это ваш `NOTION_DATABASE_ID`.

### Подключение интеграции к базе данных

1. На странице базы данных нажмите на иконку **"..."** (три точки) в правом верхнем углу.
2. Прокрутите вниз до раздела **"Connections"**.
3. Найдите и выберите созданную вами интеграцию (`FitApp Agents`).
4. Подтвердите доступ.

---

## 2. Linear

### Создание API Key (LINEAR_API_KEY)

1. Перейдите в [Linear Settings -> API](https://linear.app/settings/api).
2. В разделе **"Personal API keys"** нажмите **"Create key"**.
3. Введите имя ключа (например, `FitApp Agents`).
4. Скопируйте созданный ключ — это ваш `LINEAR_API_KEY`.

### Получение LINEAR_TEAM_ID

1. Откройте Linear и перейдите в нужную команду.
2. Нажмите `Cmd+K` (или `Ctrl+K`) и введите `Copy team ID`.
3. Если такой команды нет, можно узнать ID через API или посмотрев URL при открытии настроек команды (обычно это UUID).
   _Альтернативный способ:_ Создайте любую задачу в команде, откройте её, нажмите `Cmd+.` (Show developer console) и найдите `teamId` в данных задачи.
   _Простой способ:_ Используйте GraphQL Explorer Linear или просто скопируйте идентификатор из URL, если он там есть (но чаще там slug).
   _Самый надежный способ:_ Выполнить запрос к API Linear:
   ```graphql
   query {
     teams {
       nodes {
         id
         name
       }
     }
   }
   ```
   Используйте полученный ID как `LINEAR_TEAM_ID`.

---

## 3. Telegram

### Создание бота и получение TELEGRAM_BOT_TOKEN

1. Откройте Telegram и найдите бота **[@BotFather](https://t.me/BotFather)**.
2. Отправьте команду `/newbot`.
3. Следуйте инструкциям: введите имя бота и username (должен заканчиваться на `bot`).
4. BotFather пришлет сообщение с токеном. Скопируйте его — это ваш `TELEGRAM_BOT_TOKEN`.

### Получение TELEGRAM_CHAT_ID

1. Начните диалог с вашим новым ботом (нажмите **Start**).
2. Отправьте боту любое сообщение.
3. Перейдите по ссылке в браузере: `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`
   (замените `<YOUR_BOT_TOKEN>` на токен, полученный на предыдущем шаге).
4. В ответе JSON найдите объект `chat`. Значение поля `id` (например, `123456789`) — это ваш `TELEGRAM_CHAT_ID`.

---

## 4. YouTube API

### Создание проекта и получение YOUTUBE_API_KEY

1. Перейдите в [Google Cloud Console](https://console.cloud.google.com/).
2. Создайте новый проект (или выберите существующий).
3. В меню слева перейдите в **"APIs & Services"** -> **"Library"**.
4. В поиске введите `YouTube Data API v3`.
5. Выберите его и нажмите **"Enable"**.
6. После включения перейдите в **"APIs & Services"** -> **"Credentials"**.
7. Нажмите **"Create Credentials"** -> **"API key"**.
8. Скопируйте созданный ключ — это ваш `YOUTUBE_API_KEY`.
