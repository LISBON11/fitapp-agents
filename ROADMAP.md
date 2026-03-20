# Roadmap: fitapp-agents

> Пошаговый план реализации системы агентов для продуктовой разработки фитнес-приложения.  
> Каждый шаг содержит описание, критерии готовности и **промпт для LLM**, чтобы реализовать шаг без дополнительных объяснений.

---

## Легенда статусов

- `[ ]` — не начато
- `[-]` — в процессе
- `[x]` — завершено

---

## Фаза 0: Инфраструктура проекта

### Шаг 0.1 — Настройка TypeScript, ESLint, Prettier, Jest

**Что делаем**: Инициализируем полноценный TypeScript-проект с линтером, форматтером и тестовым фреймворком.

**Критерии готовности**:

- `tsc --noEmit` проходит без ошибок
- `eslint .` проходит без ошибок
- `prettier --check .` проходит без ошибок
- `jest` запускается (пусть без тестов)
- Есть `tsconfig.json`, `.eslintrc.json`, `.prettierrc`, `jest.config.ts`

**Промпт для LLM**:

```
Ты — опытный TypeScript-разработчик. Настрой инфраструктуру для проекта fitapp-agents.

Контекст проекта:
- Node.js + TypeScript
- Уже есть package.json с зависимостями (openai, axios, app-store-scraper, dotenv)
- devDependencies: typescript, eslint, @typescript-eslint/*, prettier, jest, ts-jest, pino, pino-pretty

Что нужно создать/настроить:
1. tsconfig.json — строгий режим (strict: true), target: ES2022, module: NodeNext, outDir: dist, rootDir: src (но agents/ и workflows/ тоже компилируются)
2. .eslintrc.json — @typescript-eslint/recommended, запрет any, требование явных типов возврата функций
3. .prettierrc — singleQuote: true, semi: true, tabWidth: 2, trailingComma: 'all', printWidth: 100
4. jest.config.ts — ts-jest, testMatch: **/__tests__/**/*.test.ts
5. .env.example — все переменные окружения (OPENAI_API_KEY, NOTION_API_KEY, NOTION_DATABASE_ID, LINEAR_API_KEY, LINEAR_TEAM_ID, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, YOUTUBE_API_KEY, REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT, LOG_LEVEL, CACHE_TTL_HOURS, MAX_LLM_ITERATIONS)
6. Обнови package.json scripts: build, dev, lint, format, test, typecheck

Правила:
- Используй паттерн Object Parameters для функций с >1 аргументом
- Все файлы должны проходить eslint и prettier
- Не используй eslint-disable комментарии
```

---

### Шаг 0.2 — Базовые типы TypeScript

**Что делаем**: Создаём все TypeScript-типы, которые используются во всей системе.

**Критерии готовности**:

- Файлы `src/types/agents.ts`, `src/types/board.ts`, `src/types/tools.ts`, `src/types/index.ts`
- Все типы экспортированы через `src/types/index.ts`
- `tsc --noEmit` проходит

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай файлы с типами для системы агентов fitapp-agents.

Прочитай docs/architecture/decisions/ADR-001-multi-agent-dev-team.md и docs/architecture/decisions/ADR-002-system-design.md для понимания системы.

Создай следующие файлы:

### src/types/agents.ts
- AgentRole (union type): 'coordinator' | 'market-scout' | 'product-analyst' | 'ux-advisor' | 'prioritizer' | 'critic' | 'task-writer'
- AgentConfig: { role, systemPrompt, tools, schedule?, triggerOn? }
- AgentState: { role, lastRunAt, tasksCompleted, currentTaskId }
- AgentRunResult: { success, output, error? }

### src/types/board.ts
- PostType: 'research' | 'feature-list' | 'ux-brief' | 'backlog' | 'task'
- PostStatus: 'published' | 'in-review' | 'approved' | 'rejected' | 'needs-revision'
- CommentType: 'review' | 'brainstorm' | 'question' | 'approval' | 'rejection'
- Comment: { id, author: AgentRole, content, type: CommentType, createdAt }
- BoardPost: { id, type: PostType, author: AgentRole, title, content, status: PostStatus, reviewers: AgentRole[], comments: Comment[], notionPageId?, createdAt, updatedAt }

### src/types/tools.ts
- ToolDefinition: { name, description, parameters: Record<string, unknown> }
- ToolResult: { toolName, result: unknown, error? }
- ToolCall: { id, name, arguments: Record<string, unknown> }

### src/types/index.ts
- Re-export всего из agents.ts, board.ts, tools.ts

Правила:
- TSDoc комментарии на русском к каждому типу
- Строгая типизация, никаких any
- Используй readonly где уместно
```

---

### Шаг 0.3 — Утилиты: logger, cache, llm-client

**Что делаем**: Создаём базовые утилиты, которые используют все агенты.

**Критерии готовности**:

- `src/utils/logger.ts` — pino logger с pretty-print в dev
- `src/utils/cache.ts` — кэш с TTL, сохранение в `data/cache/`
- `src/utils/llm-client.ts` — OpenAI клиент с retry (3 попытки, exponential backoff)
- Unit-тесты для каждой утилиты в `src/utils/__tests__/`
- Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай базовые утилиты для проекта fitapp-agents.

Стек: Node.js, TypeScript, pino (логгер), openai (SDK), jest (тесты).

### src/utils/logger.ts
Создай pino logger:
- В dev (NODE_ENV !== 'production'): pino-pretty с цветами
- В prod: JSON формат
- Экспортируй функцию createLogger(params: { name: string }): Logger
- TSDoc на русском

### src/utils/cache.ts
Создай файловый кэш:
- Хранит данные в data/cache/{key}.json
- Интерфейс: get<T>(params: { key: string }): Promise<T | null>
- Интерфейс: set<T>(params: { key: string; value: T; ttlHours?: number }): Promise<void>
- Интерфейс: invalidate(params: { key: string }): Promise<void>
- TTL по умолчанию из CACHE_TTL_HOURS env (или 24 часа)
- TSDoc на русском

### src/utils/llm-client.ts
Создай обёртку над OpenAI SDK:
- Метод chat(params: { messages: ChatMessage[]; tools?: ToolDefinition[]; maxIterations?: number }): Promise<string>
- Реализует tool_call loop: если LLM возвращает tool_calls, вызывает переданный toolExecutor и продолжает
- Retry с exponential backoff: 3 попытки, задержки 1s, 2s, 4s
- Логирует каждый вызов через pino (уровень debug)
- Логирует ошибки через pino (уровень error)
- TSDoc на русском

### Тесты
Создай unit-тесты в src/utils/__tests__/:
- cache.test.ts — тест get/set/invalidate/TTL (мокируй fs)
- llm-client.test.ts — тест retry логики (мокируй openai через jest-mock-extended)

Правила:
- Паттерн Object Parameters для функций с >1 аргументом
- Никаких any, никаких eslint-disable
- Моки должны полностью совпадать по структуре с оригиналом
```

---

## Фаза 1: Инструменты агентов (Tools)

### Шаг 1.1 — Notion Tool (доска агентов)

**Что делаем**: Создаём обёртку над Notion API для работы с доской агентов.

**Критерии готовности**:

- `src/tools/notion.ts` реализует все операции с доской
- Unit-тесты с моком Notion API
- Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай инструмент для работы с Notion API в проекте fitapp-agents.

Notion используется как "доска агентов" — место, где агенты публикуют результаты и оставляют комментарии.

Прочитай src/types/board.ts для понимания структуры данных.

### src/tools/notion.ts

Создай класс NotionTool со следующими методами:

1. createPost(params: { post: Omit<BoardPost, 'id' | 'createdAt' | 'updatedAt'> }): Promise<BoardPost>
   - Создаёт страницу в Notion database (NOTION_DATABASE_ID)
   - Маппит BoardPost → Notion page properties
   - Возвращает BoardPost с заполненным notionPageId

2. updatePostStatus(params: { postId: string; status: PostStatus }): Promise<void>
   - Обновляет статус страницы в Notion

3. addComment(params: { postId: string; comment: Omit<Comment, 'id' | 'createdAt'> }): Promise<Comment>
   - Добавляет комментарий к странице Notion

4. getPost(params: { postId: string }): Promise<BoardPost | null>
   - Получает публикацию по ID

5. listPosts(params: { status?: PostStatus; type?: PostType; limit?: number }): Promise<BoardPost[]>
   - Возвращает список публикаций с фильтрацией

6. getPendingReviews(params: { reviewerRole: AgentRole }): Promise<BoardPost[]>
   - Возвращает публикации, ожидающие ревью от конкретного агента

Используй @notionhq/client SDK (добавь в package.json).
Логируй все операции через createLogger({ name: 'notion-tool' }).

### src/tools/__tests__/notion.test.ts
Напиши unit-тесты, мокируя @notionhq/client через jest-mock-extended.

Правила:
- Паттерн Object Parameters
- TSDoc на русском
- Никаких any
```

---

### Шаг 1.2 — App Store Tool

**Что делаем**: Обёртка над `app-store-scraper` для сбора данных о конкурентах.

**Критерии готовности**:

- `src/tools/app-store.ts` — поиск приложений, получение отзывов, метаданных
- Unit-тесты с моком `app-store-scraper`
- Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай инструмент для работы с App Store в проекте fitapp-agents.

Пакет app-store-scraper уже установлен (см. package.json).

### src/tools/app-store.ts

Создай класс AppStoreTool:

Типы данных:
- AppInfo: { id, name, description, rating, reviewCount, version, releaseDate, developer, price, categories }
- AppReview: { id, userName, rating, title, text, date }
- AppSearchResult: { apps: AppInfo[] }

Методы:

1. searchApps(params: { query: string; country?: string; limit?: number }): Promise<AppSearchResult>
   - Ищет приложения по запросу (по умолчанию country: 'us', limit: 10)
   - Кэширует результат через cache.ts (ключ: `app-store-search-{query}-{country}`)

2. getAppInfo(params: { appId: string; country?: string }): Promise<AppInfo>
   - Получает метаданные приложения
   - Кэширует результат (ключ: `app-store-info-{appId}-{country}`)

3. getReviews(params: { appId: string; country?: string; page?: number; sortBy?: 'recent' | 'helpful' }): Promise<AppReview[]>
   - Получает отзывы (по умолчанию page: 1, sortBy: 'recent')
   - Кэширует результат (ключ: `app-store-reviews-{appId}-{country}-{page}-{sortBy}`)

4. getTopNegativeReviews(params: { appId: string; country?: string; limit?: number }): Promise<AppReview[]>
   - Возвращает отзывы с рейтингом 1-2 звезды

5. getTopPositiveReviews(params: { appId: string; country?: string; limit?: number }): Promise<AppReview[]>
   - Возвращает отзывы с рейтингом 4-5 звёзд

Логируй через createLogger({ name: 'app-store-tool' }).

### src/tools/__tests__/app-store.test.ts
Напиши unit-тесты, мокируя app-store-scraper.

Правила:
- Паттерн Object Parameters
- TSDoc на русском
- Никаких any
```

---

### Шаг 1.3 — Web Search Tool

**Что делаем**: Инструмент для веб-поиска и парсинга страниц конкурентов.

**Критерии готовности**:

- `src/tools/web-search.ts` — поиск через DuckDuckGo API, парсинг HTML через cheerio
- Unit-тесты с моком axios
- Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай инструмент для веб-поиска в проекте fitapp-agents.

Стек: axios (уже установлен), cheerio (добавь в package.json).

### src/tools/web-search.ts

Создай класс WebSearchTool:

Типы данных:
- SearchResult: { title, url, snippet }
- PageContent: { url, title, text, links: string[] }

Методы:

1. search(params: { query: string; limit?: number }): Promise<SearchResult[]>
   - Использует DuckDuckGo Instant Answer API (https://api.duckduckgo.com/?q={query}&format=json)
   - Кэширует результат (ключ: `web-search-{query}`, TTL: 6 часов)
   - limit по умолчанию: 10

2. fetchPage(params: { url: string }): Promise<PageContent>
   - Загружает страницу через axios
   - Парсит через cheerio: извлекает title, основной текст (без nav/footer/script/style), ссылки
   - Кэширует результат (ключ: `web-page-{url}`, TTL: 24 часа)
   - Таймаут запроса: 10 секунд
   - User-Agent: 'fitapp-agents/1.0'

3. searchReddit(params: { query: string; subreddits?: string[]; limit?: number }): Promise<SearchResult[]>
   - Ищет через DuckDuckGo с фильтром site:reddit.com
   - subreddits по умолчанию: ['fitness', 'GYM', 'bodybuilding', 'loseit']

Логируй через createLogger({ name: 'web-search-tool' }).

### src/tools/__tests__/web-search.test.ts
Напиши unit-тесты, мокируя axios.

Правила:
- Паттерн Object Parameters
- TSDoc на русском
- Никаких any
```

---

### Шаг 1.4 — Telegram Tool (уведомления)

**Что делаем**: Инструмент для отправки уведомлений разработчику через Telegram.

**Критерии готовности**:

- [x] `src/tools/telegram.ts` — отправка сообщений, форматирование
- [x] Unit-тесты с моком axios
- [x] Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай инструмент для Telegram-уведомлений в проекте fitapp-agents.

Telegram Bot API используется для уведомления разработчика о событиях системы агентов.

### src/tools/telegram.ts

Создай класс TelegramTool:

Типы данных:
- NotificationType: 'info' | 'warning' | 'error' | 'approval-needed' | 'agent-completed'
- Notification: { type: NotificationType; title: string; message: string; postId?: string; postUrl?: string }

Методы:

1. sendNotification(params: { notification: Notification }): Promise<void>
   - Отправляет сообщение в Telegram через Bot API
   - URL: https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage
   - Форматирует сообщение в Markdown:
     - 🔵 info, ⚠️ warning, 🔴 error, 👤 approval-needed, ✅ agent-completed
     - Если есть postUrl — добавляет кнопку "Открыть в Notion"
   - Логирует успех/ошибку

2. sendApprovalRequest(params: { postId: string; postTitle: string; postUrl: string; summary: string }): Promise<void>
   - Специализированный метод для запроса одобрения от разработчика
   - Форматирует сообщение с кратким резюме и ссылкой на Notion

3. sendAgentError(params: { agentRole: AgentRole; error: string; taskId?: string }): Promise<void>
   - Уведомление об ошибке агента

Логируй через createLogger({ name: 'telegram-tool' }).

### src/tools/__tests__/telegram.test.ts
Напиши unit-тесты, мокируя axios.

Правила:
- Паттерн Object Parameters
- TSDoc на русском
- Никаких any
```

---

### Шаг 1.5 — Linear Tool (таск-трекер)

**Что делаем**: Инструмент для создания задач в Linear.

**Критерии готовности**:

- [x] `src/tools/linear.ts` — создание issues, обновление статусов
- [x] Unit-тесты с моком Linear API
- [x] Все тесты проходят

**Промпт для LLM**:

```
Ты — TypeScript-разработчик. Создай инструмент для работы с Linear API в проекте fitapp-agents.

Linear используется как таск-трекер разработчика. Таск-менеджер (агент) создаёт здесь задачи разработки.

Используй @linear/sdk (добавь в package.json).

### src/tools/linear.ts

Создай класс LinearTool:

Типы данных:
- LinearIssue: { id, title, description, priority, labels: string[], url }
- CreateIssueParams: { title, description, priority?: 0|1|2|3|4, labelNames?: string[], parentId?: string }
- LinearLabel: { id, name, color }

Методы:

1. createIssue(params: { issue: CreateIssueParams }): Promise<LinearIssue>
   - Создаёт issue в команде LINEAR_TEAM_ID
   - priority: 0=нет, 1=срочно, 2=высокий, 3=средний, 4=низкий
   - Логирует созданный issue

2. createSubIssue(params: { parentId: string; issue: CreateIssueParams }): Promise<LinearIssue>
   - Создаёт дочернюю задачу

3. getOrCreateLabel(params: { name: string; color?: string }): Promise<LinearLabel>
   - Возвращает существующий лейбл или создаёт новый

4. listIssues(params: { labelName?: string; limit?: number }): Promise<LinearIssue[]>
   - Возвращает список задач с фильтрацией

Логируй через createLogger({ name: 'linear-tool' }).

### src/tools/__tests__/linear.test.ts
Напиши unit-тесты, мокируя @linear/sdk через jest-mock-extended.

Правила:
- Паттерн Object Parameters
- TSDoc на русском
- Никаких any
```

---

## Фаза 2: Базовый класс агента и AgentRunner

### Шаг 2.1 — BaseAgent и AgentRunner

**Что делаем**: Создаём абстрактный базовый класс агента и раннер, который управляет tool_call циклом.

**Критерии готовности**:

- [x] `agents/base-agent.ts` — абстрактный класс с общей логикой
- [x] `src/utils/agent-runner.ts` — запуск агента, tool_call loop
- [x] Unit-тесты для agent-runner
- [x] Все тесты проходят

**Промпт для LLM**:

````
Ты — TypeScript-разработчик. Создай базовый класс агента и раннер для проекта fitapp-agents.

Прочитай:
- docs/architecture/decisions/ADR-002-system-design.md (секция "Жизненный цикл вызова агента")
- src/types/agents.ts, src/types/tools.ts

### agents/base-agent.ts

Создай абстрактный класс BaseAgent:

```typescript
abstract class BaseAgent {
  protected readonly config: AgentConfig;
  protected readonly logger: Logger;
  protected readonly llmClient: LLMClient;
  protected readonly notionTool: NotionTool;

  constructor(params: { config: AgentConfig });

  /** Основной метод агента — реализуется в каждом агенте */
  abstract run(params: { task: string; context?: string }): Promise<AgentRunResult>;

  /** Загружает состояние агента из data/agents/state/{role}.json */
  protected loadState(): Promise<AgentState>;

  /** Сохраняет состояние агента */
  protected saveState(params: { state: AgentState }): Promise<void>;

  /** Публикует результат на доску */
  protected publishToBoard(params: {
    type: PostType;
    title: string;
    content: string;
    reviewers: AgentRole[];
  }): Promise<BoardPost>;
}
````

### src/utils/agent-runner.ts

Создай AgentRunner:

```typescript
class AgentRunner {
  run(params: {
    agent: BaseAgent;
    task: string;
    context?: string;
    toolExecutors: Record<string, (args: Record<string, unknown>) => Promise<unknown>>;
  }): Promise<AgentRunResult>;
}
```

Логика run():

1. Формирует messages: [{ role: 'system', content: config.systemPrompt }, { role: 'user', content: task }]
2. Цикл (до MAX_LLM_ITERATIONS):
   a. Вызывает llmClient.chat({ messages, tools: config.tools })
   b. Если ответ — tool_calls: выполняет каждый tool через toolExecutors, добавляет результаты в messages
   c. Если ответ — текст: возвращает { success: true, output: text }
3. Если превышен лимит итераций: возвращает { success: false, error: 'Max iterations exceeded' }
4. Логирует каждую итерацию (уровень debug)

### src/utils/**tests**/agent-runner.test.ts

Напиши unit-тесты, мокируя LLMClient и toolExecutors.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

## Фаза 3: Агенты

### Шаг 3.1 — Агент: Разведчик (Market Scout)

**Что делаем**: Первый рабочий агент — собирает данные о конкурентах из App Store и веба.

**Критерии готовности**:
- `agents/market-scout.ts` — полная реализация
- Системный промпт, инструменты, логика публикации отчёта
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Разведчик" (Market Scout) для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Разведчик")
- agents/base-agent.ts
- src/tools/app-store.ts, src/tools/web-search.ts

### agents/market-scout.ts

Создай класс MarketScout extends BaseAgent:

**Системный промпт** (встрой в код):

```
Ты — Разведчик, специалист по конкурентному анализу фитнес-приложений.

Твоя задача: собрать полный профиль конкурентов в категории gym/workout tracker.

Для каждого конкурента собери:
1. Метаданные из App Store: рейтинг, количество отзывов, описание
2. Топ-5 позитивных отзывов (что хвалят)
3. Топ-5 негативных отзывов (на что жалуются)
4. Веб-поиск: что пишут о приложении на Reddit и в обзорах
5. Ключевые фичи из описания

Формат отчёта:
## [Название приложения]
- Рейтинг: X/5 (N отзывов)
- Ключевые фичи: ...
- Хвалят за: ...
- Ругают за: ...
- Инсайты для нашего приложения: ...

В конце: Сравнительная матрица и топ-3 незакрытые боли пользователей.
```

**Инструменты агента** (tool definitions для OpenAI):

- search_app_store: { query: string, country?: string }
- get_app_reviews: { appId: string, country?: string }
- search_web: { query: string }
- search_reddit: { query: string }

**Метод run()**:

1. Парсит задачу (список конкурентов или запрос на поиск)
2. Запускает LLM с инструментами
3. Публикует результат на доску (type: 'research', reviewers: ['product-analyst', 'ux-advisor', 'critic'])
4. Возвращает AgentRunResult

### agents/**tests**/market-scout.test.ts

Напиши unit-тесты, мокируя AppStoreTool, WebSearchTool, NotionTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.2 — Агент: Критик (Devil's Advocate)

**Что делаем**: Агент-ревьювер, который проверяет работу других агентов.

**Критерии готовности**:
- `agents/critic.ts` — полная реализация
- Логика получения публикаций на ревью, добавления комментариев
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Критик" (Devil's Advocate) для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Критик")
- agents/base-agent.ts
- src/tools/notion.ts

### agents/critic.ts

Создай класс Critic extends BaseAgent:

**Системный промпт**:

```
Ты — Критик, жёсткий ревьювер всех решений команды агентов.

Твоя задача: найти слабые места в публикациях других агентов.

При ревью задавай себе вопросы:
- Данные актуальны? (не старше 6 месяцев)
- Выводы подкреплены данными или это домыслы?
- Нет ли противоречий с другими публикациями?
- Реалистичны ли оценки?
- Что упущено?

Формат ответа:
✅ Что хорошо: ...
⚠️ Замечания: (нумерованный список)
❌ Блокеры (если есть): ...
Вердикт: ОДОБРЕНО / ТРЕБУЕТ ДОРАБОТКИ / ОТКЛОНЕНО

Будь конкретным. Не одобряй работу, если есть серьёзные замечания.
```

**Метод run()**:

1. Получает список публикаций, ожидающих ревью (notionTool.getPendingReviews)
2. Для каждой публикации:
   a. Читает содержимое
   b. Запускает LLM для анализа
   c. Добавляет комментарий (notionTool.addComment)
   d. Если ОДОБРЕНО → обновляет статус на 'approved', отправляет Telegram-уведомление разработчику
   e. Если ТРЕБУЕТ ДОРАБОТКИ → обновляет статус на 'needs-revision'
3. Возвращает AgentRunResult с количеством проверенных публикаций

### agents/**tests**/critic.test.ts

Напиши unit-тесты, мокируя NotionTool, TelegramTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.3 — Агент: Координатор (Orchestrator)

**Что делаем**: Мозговой центр системы — генерирует задачи и распределяет их.

**Критерии готовности**:
- `agents/coordinator.ts` — полная реализация
- Логика генерации задач, мониторинга статусов
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Координатор" (Orchestrator) для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Координатор")
- agents/base-agent.ts
- src/tools/notion.ts, src/tools/telegram.ts

### agents/coordinator.ts

Создай класс Coordinator extends BaseAgent:

**Системный промпт**:

```
Ты — Координатор, мозговой центр системы агентов для разработки фитнес-приложения.

Твои задачи:
1. Анализировать текущее состояние доски (какие публикации есть, какие статусы)
2. Определять, что нужно сделать дальше
3. Генерировать конкретные задачи для агентов
4. Следить за прогрессом

Правила:
- Генерируй 3-5 задач за раз, не больше
- Задачи должны быть конкретными и actionable
- Учитывай зависимости: Аналитик работает после Разведчика, Приоритизатор — после Аналитика
- Если публикация ждёт ревью больше 2 часов — напомни Критику

Формат задачи:
АГЕНТ: [роль]
ЗАДАЧА: [конкретное описание]
ПРИОРИТЕТ: [высокий/средний/низкий]
```

**Метод run()**:

1. Получает список всех публикаций с доски
2. Анализирует статусы (что застряло, что нужно сделать)
3. Запускает LLM для генерации задач
4. Сохраняет задачи в data/agents/state/coordinator.json
5. Уведомляет разработчика если нужно его решение (есть публикации со статусом 'approved')
6. Возвращает AgentRunResult

### agents/**tests**/coordinator.test.ts

Напиши unit-тесты, мокируя NotionTool, TelegramTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.4 — Агент: Продуктовый аналитик (Product Analyst)

**Что делаем**: Агент, который превращает исследования в список фич.

**Критерии готовности**:
- `agents/product-analyst.ts` — полная реализация
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Продуктовый аналитик" для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Продуктовый аналитик")
- agents/base-agent.ts
- src/tools/notion.ts

### agents/product-analyst.ts

Создай класс ProductAnalyst extends BaseAgent:

**Системный промпт**:

```
Ты — Продуктовый аналитик для фитнес-приложения.

Твоя задача: превращать исследования конкурентов в конкретные продуктовые решения.

При анализе исследования:
1. Выдели незакрытые боли пользователей (что есть у всех конкурентов, но плохо реализовано)
2. Найди "белые пятна" (чего нет ни у кого, но пользователи просят)
3. Предложи 5-10 фич с обоснованием

Формат фичи:
### [Название фичи]
- Боль: [какую проблему решает]
- Для кого: [целевая аудитория]
- Почему сейчас: [данные из исследования]
- Потенциальный impact: [высокий/средний/низкий]
- Уникальность: [есть ли у конкурентов]
```

**Метод run()**:

1. Получает одобренные исследования с доски (type: 'research', status: 'approved')
2. Для каждого исследования запускает LLM-анализ
3. Публикует список фич на доску (type: 'feature-list', reviewers: ['ux-advisor', 'prioritizer', 'critic'])
4. Возвращает AgentRunResult

### agents/**tests**/product-analyst.test.ts

Напиши unit-тесты, мокируя NotionTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.5 — Агент: UX Советник (UX Advisor)

**Что делаем**: Агент-эксперт по UX, который анализирует фичи с точки зрения пользовательского опыта.

**Критерии готовности**:
- `agents/ux-advisor.ts` — полная реализация
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "UX Советник" для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "UX/UI Советник")
- agents/base-agent.ts

### agents/ux-advisor.ts

Создай класс UXAdvisor extends BaseAgent:

**Системный промпт**:

```
Ты — UX Советник для фитнес-приложения. Эксперт по пользовательскому опыту.

Твоя задача: анализировать предложенные фичи с точки зрения UX и давать рекомендации.

При анализе фичи:
1. Опиши user flow (шаги пользователя)
2. Укажи UX-паттерны, которые стоит использовать
3. Предупреди о потенциальных UX-проблемах
4. Дай рекомендации по onboarding для новой фичи

Опирайся на данные из исследований конкурентов (что раздражает пользователей в существующих приложениях).

Формат UX-брифа:
### [Название фичи]
**User Flow**: шаг 1 → шаг 2 → ...
**UX-паттерны**: ...
**Риски**: ...
**Рекомендации**: ...
```

**Метод run()**:

1. Получает одобренные списки фич с доски (type: 'feature-list', status: 'approved')
2. Для каждого списка создаёт UX-брифы
3. Публикует на доску (type: 'ux-brief', reviewers: ['critic'])
4. Возвращает AgentRunResult

### agents/**tests**/ux-advisor.test.ts

Напиши unit-тесты, мокируя NotionTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.6 — Агент: Приоритизатор (Prioritizer)

**Что делаем**: Агент, который расставляет приоритеты в бэклоге.

**Критерии готовности**:
- `agents/prioritizer.ts` — полная реализация
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Приоритизатор" для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Приоритизатор")
- agents/base-agent.ts

### agents/prioritizer.ts

Создай класс Prioritizer extends BaseAgent:

**Системный промпт**:

```
Ты — Приоритизатор для фитнес-приложения. Расставляешь приоритеты в бэклоге.

Используй матрицу Impact × Effort × Risk:
- Impact (1-10): насколько сильно фича влияет на ключевые метрики
- Effort (1-10): сложность реализации (1 = легко, 10 = очень сложно)
- Risk (1-10): риск провала или ненужности (1 = низкий, 10 = высокий)
- Score = Impact / (Effort × Risk) × 100

Определи MVP: минимальный набор фич для первого релиза.

Формат бэклога:
| # | Фича | Impact | Effort | Risk | Score | MVP? |
|---|------|--------|--------|------|-------|------|
| 1 | ...  | 9      | 3      | 2    | 150   | ✅   |
```

**Метод run()**:

1. Получает одобренные списки фич и UX-брифы с доски
2. Запускает LLM для приоритизации
3. Публикует приоритизированный бэклог (type: 'backlog', reviewers: ['critic'])
4. Возвращает AgentRunResult

### agents/**tests**/prioritizer.test.ts

Напиши unit-тесты, мокируя NotionTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 3.7 — Агент: Таск-менеджер (Task Writer)

**Что делаем**: Финальный агент — создаёт задачи в Linear из одобренных решений.

**Критерии готовности**:
- `agents/task-writer.ts` — полная реализация
- Unit-тесты
- Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай агента "Таск-менеджер" для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Таск-менеджер")
- agents/base-agent.ts
- src/tools/linear.ts

### agents/task-writer.ts

Создай класс TaskWriter extends BaseAgent:

**Системный промпт**:

```
Ты — Таск-менеджер. Переводишь одобренные продуктовые решения в конкретные задачи разработки.

Каждая задача должна быть:
- Actionable: не "сделать хорошо", а "реализовать экран X с полями Y, Z"
- С acceptance criteria: чёткие критерии готовности
- С ссылкой на исследование (откуда взялась задача)

Формат задачи:
**Название**: [глагол + что делаем]
**Описание**: [контекст, зачем это нужно]
**Acceptance Criteria**:
- [ ] Критерий 1
- [ ] Критерий 2
**Ссылки**: [ссылка на Notion-публикацию]
**Приоритет**: [urgent/high/medium/low]
**Лейблы**: [feature, ux, research, etc.]
```

**Метод run()**:

1. Получает одобренные бэклоги с доски (type: 'backlog', status: 'approved')
2. Для каждой фичи из бэклога:
   a. Запускает LLM для генерации задачи
   b. Создаёт issue в Linear (linearTool.createIssue)
   c. Если фича большая — создаёт подзадачи (linearTool.createSubIssue)
3. Отправляет Telegram-уведомление разработчику о созданных задачах
4. Возвращает AgentRunResult

### agents/**tests**/task-writer.test.ts

Напиши unit-тесты, мокируя NotionTool, LinearTool, TelegramTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

## Фаза 4: Планировщик и Workflows

### Шаг 4.1 — Scheduler (node-cron)

**Что делаем**: Планировщик, который запускает агентов по расписанию.

**Критерии готовности**:
- [x] `src/utils/scheduler.ts` — обёртка над node-cron
- [x] Конфигурация расписания для каждого агента
- [x] Unit-тесты
- [x] Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай планировщик для проекта fitapp-agents.

Добавь node-cron в package.json.

### src/utils/scheduler.ts

Создай класс Scheduler:

Расписание агентов (из ADR-001):

- coordinator: каждые 15 минут ('_/15 _ \* \* \*')
- market-scout: раз в день в 09:00 ('0 9 \* \* \*')
- critic: каждые 10 минут ('_/10 _ \* \* \*')
- product-analyst, ux-advisor, prioritizer, task-writer: по триггеру (не по расписанию)

Методы:

1. start(): void
   - Регистрирует все cron-задачи
   - Логирует запуск каждого агента

2. stop(): void
   - Останавливает все cron-задачи

3. runAgentNow(params: { agentRole: AgentRole; task: string }): Promise<AgentRunResult>
   - Запускает агента немедленно (для триггерного запуска)

Логируй через createLogger({ name: 'scheduler' }).

### src/utils/**tests**/scheduler.test.ts

Напиши unit-тесты, мокируя node-cron и агентов.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 4.2 — Research Pipeline

**Что делаем**: Workflow, который связывает Разведчика → Аналитика → UX Советника → Приоритизатора.

**Критерии готовности**:
- [x] `workflows/research-pipeline.ts` — полная реализация
- [x] Unit-тесты
- [x] Все тесты проходят

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай research pipeline для проекта fitapp-agents.

Прочитай:

- docs/architecture/decisions/ADR-001-multi-agent-dev-team.md (секция "Pipeline")
- agents/\*.ts

### workflows/research-pipeline.ts

Создай класс ResearchPipeline:

Pipeline шаги:

1. MarketScout.run({ task: 'Исследуй топ-5 конкурентов в категории gym tracker' })
2. Ждём одобрения Критика (polling notionTool.listPosts каждые 5 минут)
3. ProductAnalyst.run({ task: 'Проанализируй одобренное исследование, предложи фичи' })
4. Ждём одобрения Критика
5. UXAdvisor.run({ task: 'Создай UX-брифы для одобренных фич' })
6. Ждём одобрения Критика
7. Prioritizer.run({ task: 'Приоритизируй бэклог' })
8. Ждём одобрения Критика + финального одобрения человека
9. TaskWriter.run({ task: 'Создай задачи в Linear' })

Методы:

1. run(params: { competitors?: string[] }): Promise<void>
   - Запускает полный pipeline
   - Логирует каждый шаг
   - При ошибке — уведомляет через Telegram

2. waitForApproval(params: { postType: PostType; timeoutMinutes?: number }): Promise<BoardPost>
   - Ждёт появления одобренной публикации нужного типа
   - Таймаут по умолчанию: 60 минут
   - Если таймаут — бросает ошибку

### workflows/**tests**/research-pipeline.test.ts

Напиши unit-тесты, мокируя всех агентов и NotionTool.

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

### Шаг 4.3 — Точка входа (index.ts)

**Что делаем**: Главный файл, который запускает всю систему.

**Критерии готовности**:
- [x] `src/index.ts` — точка входа
- [x] `npm run dev` запускает систему
- [x] Логи показывают запуск агентов

**Промпт для LLM**:
```

Ты — TypeScript-разработчик. Создай точку входа для проекта fitapp-agents.

### src/index.ts

Создай главный файл:

1. Загружает .env через dotenv
2. Валидирует обязательные переменные окружения (OPENAI_API_KEY, NOTION_API_KEY, NOTION_DATABASE_ID, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, LINEAR_API_KEY, LINEAR_TEAM_ID)
3. Если переменная отсутствует — логирует ошибку и завершает процесс
4. Создаёт экземпляры всех агентов
5. Запускает Scheduler
6. Логирует успешный запуск системы
7. Обрабатывает SIGTERM/SIGINT — graceful shutdown (останавливает Scheduler)

Добавь в package.json scripts:

- "dev": "ts-node src/index.ts"
- "start": "node dist/index.js"

Логируй через createLogger({ name: 'main' }).

Правила:

- TSDoc на русском
- Никаких any
- Graceful shutdown обязателен

```

---

## Фаза 5: Интеграционное тестирование и запуск

### Шаг 5.1 — Настройка внешних сервисов

**Что делаем**: Настраиваем Notion workspace, Linear проект, Telegram бота.

**Критерии готовности**:
- Notion database создана с нужными полями
- Linear команда настроена
- Telegram бот создан и отвечает
- `.env` заполнен реальными ключами

**Промпт для LLM**:
```

Ты — DevOps-инженер. Создай инструкцию по настройке внешних сервисов для fitapp-agents.

Создай файл docs/setup/EXTERNAL-SERVICES.md с пошаговыми инструкциями:

### 1. Notion

- Как создать Integration и получить NOTION_API_KEY
- Как создать Database "Доска агентов" с полями:
  - Title (title)
  - Type (select): research, feature-list, ux-brief, backlog, task
  - Status (select): published, in-review, approved, rejected, needs-revision
  - Author (select): coordinator, market-scout, product-analyst, ux-advisor, prioritizer, critic, task-writer
  - Reviewers (multi-select): те же значения
  - CreatedAt (date)
  - UpdatedAt (date)
- Как получить NOTION_DATABASE_ID

### 2. Linear

- Как создать API key (LINEAR_API_KEY)
- Как получить LINEAR_TEAM_ID

### 3. Telegram

- Как создать бота через @BotFather
- Как получить TELEGRAM_BOT_TOKEN
- Как получить TELEGRAM_CHAT_ID

### 4. YouTube API

- Как создать проект в Google Cloud Console
- Как включить YouTube Data API v3
- Как получить YOUTUBE_API_KEY

Инструкция должна быть понятна человеку без опыта работы с этими сервисами.

```

---

### Шаг 5.2 — Smoke test: первый запуск

**Что делаем**: Запускаем систему и проверяем, что всё работает end-to-end.

**Критерии готовности**:
- Система запускается без ошибок
- Разведчик собирает данные о хотя бы одном конкуренте
- Публикация появляется в Notion
- Критик оставляет комментарий
- Telegram-уведомление приходит

**Промпт для LLM**:
```

Ты — QA-инженер. Создай smoke test скрипт для проекта fitapp-agents.

### scripts/smoke-test.ts

Создай скрипт, который:

1. Проверяет подключение к Notion (listPosts)
2. Проверяет подключение к Linear (listIssues)
3. Проверяет подключение к Telegram (sendNotification с типом 'info')
4. Запускает MarketScout с задачей: 'Исследуй приложение Strong (id: 464254577 в App Store)'
5. Ждёт 30 секунд
6. Проверяет, что публикация появилась в Notion
7. Выводит результат: ✅ или ❌ для каждой проверки

Добавь в package.json scripts:

- "smoke-test": "ts-node scripts/smoke-test.ts"

Правила:

- Паттерн Object Parameters
- TSDoc на русском
- Никаких any

```

---

## Сводная таблица шагов

| Фаза | Шаг | Описание | Зависит от |
|------|-----|----------|------------|
| 0 | 0.1 | TypeScript + ESLint + Jest | — |
| 0 | 0.2 | Базовые типы | 0.1 |
| 0 | 0.3 | Утилиты (logger, cache, llm-client) | 0.2 |
| 1 | 1.1 | Notion Tool | 0.3 |
| 1 | 1.2 | App Store Tool | 0.3 |
| 1 | 1.3 | Web Search Tool | 0.3 |
| 1 | 1.4 | Telegram Tool | 0.3 |
| 1 | 1.5 | Linear Tool | 0.3 |
| 2 | 2.1 | BaseAgent + AgentRunner | 1.1, 0.3 |
| 3 | 3.1 | Агент: Разведчик | 2.1, 1.2, 1.3 |
| 3 | 3.2 | Агент: Критик | 2.1, 1.4 |
| 3 | 3.3 | Агент: Координатор | 2.1, 1.4 |
| 3 | 3.4 | Агент: Продуктовый аналитик | 2.1 |
| 3 | 3.5 | Агент: UX Советник | 2.1 |
| 3 | 3.6 | Агент: Приоритизатор | 2.1 |
| 3 | 3.7 | Агент: Таск-менеджер | 2.1, 1.5 |
| 4 | 4.1 | Scheduler | 3.1–3.7 |
| 4 | 4.2 | Research Pipeline | 4.1 |
| 4 | 4.3 | Точка входа (index.ts) | 4.2 |
| 5 | 5.1 | Настройка внешних сервисов | — |
| 5 | 5.2 | Smoke test | 4.3, 5.1 |

---

## Связанные документы

- [ADR-001: Команда агентов](docs/architecture/decisions/ADR-001-multi-agent-dev-team.md)
- [ADR-002: System Design](docs/architecture/decisions/ADR-002-system-design.md)
- [BDR-001: Бизнес-решение](docs/business/decisions/BDR-001-ai-agents-for-product-development.md)
```
