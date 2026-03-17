# ADR-002: System Design — Детальная архитектура системы агентов

**Дата**: 2026-03-17  
**Статус**: Принято  
**Контекст**: Детализация технической реализации системы из ADR-001

---

## Обзор системы

Система состоит из 7 специализированных агентов, которые взаимодействуют через центральную «Доску» (Notion). Каждый агент — это TypeScript-класс с системным промптом, набором инструментов и чётко определённым входом/выходом.

---

## Диаграмма компонентов

```
┌─────────────────────────────────────────────────────────────────────┐
│                        fitapp-agents                                │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                    Scheduler (node-cron)                     │   │
│  │  • Coordinator: каждые 15 мин                                │   │
│  │  • MarketScout: 1 раз в день (09:00)                         │   │
│  │  • Critic: каждые 10 мин                                     │   │
│  └──────────────────────┬───────────────────────────────────────┘   │
│                         │ trigger                                   │
│  ┌──────────────────────▼───────────────────────────────────────┐   │
│  │                   Agent Runner                               │   │
│  │  • Загружает агента по имени                                 │   │
│  │  • Передаёт контекст (задача + история)                      │   │
│  │  • Обрабатывает tool_calls от LLM                            │   │
│  │  • Сохраняет результат на Доску                              │   │
│  └──────┬──────────────────────────────────────────────┬────────┘   │
│         │                                              │            │
│  ┌──────▼──────┐                              ┌────────▼────────┐   │
│  │   Agents    │                              │     Tools       │   │
│  │             │                              │                 │   │
│  │ coordinator │                              │ notion.ts       │   │
│  │ market-scout│◄────── OpenAI GPT-4o ───────►│ linear.ts       │   │
│  │ product-    │        (tool_calls)          │ app-store.ts    │   │
│  │  analyst    │                              │ web-search.ts   │   │
│  │ ux-advisor  │                              │ telegram.ts     │   │
│  │ prioritizer │                              │ youtube.ts      │   │
│  │ critic      │                              │ reddit.ts       │   │
│  │ task-writer │                              └────────┬────────┘   │
│  └─────────────┘                                      │            │
│                                                       │            │
│  ┌────────────────────────────────────────────────────▼────────┐   │
│  │                    External APIs                            │   │
│  │  Notion API │ Linear API │ App Store │ YouTube │ Reddit     │   │
│  │  Telegram Bot API │ OpenAI API                              │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    data/ (локальное хранилище)              │   │
│  │  data/agents/state/   — состояние каждого агента            │   │
│  │  data/cache/          — кэш дорогих API-вызовов             │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Структура проекта (детальная)

```
fitapp-agents/
├── agents/
│   ├── base-agent.ts            # Абстрактный базовый класс агента
│   ├── coordinator.ts           # Координатор
│   ├── market-scout.ts          # Разведчик
│   ├── product-analyst.ts       # Продуктовый аналитик
│   ├── ux-advisor.ts            # UX Советник
│   ├── prioritizer.ts           # Приоритизатор
│   ├── critic.ts                # Критик
│   └── task-writer.ts           # Таск-менеджер
│
├── workflows/
│   ├── research-pipeline.ts     # Разведчик → Аналитик → Ревью
│   └── task-pipeline.ts         # Одобрение → Запись задач
│
├── src/
│   ├── tools/
│   │   ├── notion.ts            # Notion API (доска агентов)
│   │   ├── linear.ts            # Linear API (таск-трекер)
│   │   ├── app-store.ts         # App Store / Google Play scraper
│   │   ├── web-search.ts        # Веб-поиск через Axios + cheerio
│   │   ├── youtube.ts           # YouTube Data API v3
│   │   ├── reddit.ts            # Reddit API
│   │   └── telegram.ts          # Telegram Bot (уведомления)
│   │
│   ├── types/
│   │   ├── agents.ts            # AgentRole, AgentConfig, AgentState
│   │   ├── board.ts             # BoardPost, Comment, PostStatus
│   │   ├── tools.ts             # ToolDefinition, ToolResult
│   │   └── index.ts             # Re-exports
│   │
│   └── utils/
│       ├── logger.ts            # pino logger
│       ├── scheduler.ts         # node-cron обёртка
│       ├── llm-client.ts        # OpenAI клиент с retry/backoff
│       ├── cache.ts             # Кэширование API-ответов
│       └── agent-runner.ts      # Запуск агента (tool_call loop)
│
├── data/
│   ├── agents/
│   │   └── state/               # {agent-name}.json — состояние агента
│   └── cache/                   # Кэш API-ответов
│
├── __tests__/                   # Unit-тесты (зеркало структуры src/)
│
├── docs/
│   ├── architecture/decisions/
│   └── business/decisions/
│
├── .env.example                 # Шаблон переменных окружения
├── tsconfig.json
├── jest.config.ts
├── .eslintrc.json
└── package.json
```

---

## Типы данных (TypeScript)

### Агенты

```typescript
// src/types/agents.ts

type AgentRole =
  | 'coordinator'
  | 'market-scout'
  | 'product-analyst'
  | 'ux-advisor'
  | 'prioritizer'
  | 'critic'
  | 'task-writer';

interface AgentConfig {
  role: AgentRole;
  systemPrompt: string;
  tools: ToolDefinition[];
  schedule?: string; // cron-выражение (если по расписанию)
  triggerOn?: PostType[]; // типы публикаций, которые триггерят агента
}

interface AgentState {
  role: AgentRole;
  lastRunAt: Date | null;
  tasksCompleted: number;
  currentTaskId: string | null;
}
```

### Доска

```typescript
// src/types/board.ts

type PostType = 'research' | 'feature-list' | 'ux-brief' | 'backlog' | 'task';
type PostStatus = 'published' | 'in-review' | 'approved' | 'rejected' | 'needs-revision';
type CommentType = 'review' | 'brainstorm' | 'question' | 'approval' | 'rejection';

interface BoardPost {
  id: string;
  type: PostType;
  author: AgentRole;
  title: string;
  content: string;
  status: PostStatus;
  reviewers: AgentRole[];
  comments: Comment[];
  notionPageId?: string; // ID страницы в Notion
  createdAt: Date;
  updatedAt: Date;
}

interface Comment {
  id: string;
  author: AgentRole;
  content: string;
  type: CommentType;
  createdAt: Date;
}
```

### Инструменты

```typescript
// src/types/tools.ts

interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
}

interface ToolResult {
  toolName: string;
  result: unknown;
  error?: string;
}
```

---

## Базовый класс агента

```typescript
// agents/base-agent.ts

abstract class BaseAgent {
  protected config: AgentConfig;
  protected logger: Logger;
  protected llmClient: LLMClient;

  abstract run(params: { task: string; context?: string }): Promise<string>;

  protected async executeToolCall(params: {
    toolName: string;
    toolArgs: Record<string, unknown>;
  }): Promise<ToolResult>;

  protected async runLLMLoop(params: {
    messages: Message[];
    maxIterations?: number;
  }): Promise<string>;
}
```

---

## Жизненный цикл вызова агента

```
1. Scheduler / Trigger вызывает AgentRunner.run({ agentRole, task })
2. AgentRunner загружает AgentConfig (системный промпт, инструменты)
3. AgentRunner загружает AgentState из data/agents/state/{role}.json
4. AgentRunner формирует начальные messages: [system, user(task)]
5. Цикл tool_call:
   a. Отправляет messages в OpenAI
   b. Если ответ содержит tool_calls → выполняет инструменты
   c. Добавляет результаты инструментов в messages
   d. Повторяет до получения финального текстового ответа
6. AgentRunner публикует результат на Доску (Notion)
7. AgentRunner обновляет AgentState
8. Coordinator получает уведомление о новой публикации
```

---

## Переменные окружения (.env)

```bash
# LLM
OPENAI_API_KEY=sk-...

# Notion (доска агентов)
NOTION_API_KEY=secret_...
NOTION_DATABASE_ID=...          # ID базы данных "Доска агентов"

# Linear (таск-трекер разработчика)
LINEAR_API_KEY=lin_api_...
LINEAR_TEAM_ID=...

# Telegram (уведомления)
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_ID=...

# YouTube
YOUTUBE_API_KEY=...

# Reddit
REDDIT_CLIENT_ID=...
REDDIT_CLIENT_SECRET=...
REDDIT_USER_AGENT=fitapp-agents/1.0

# App Store
# (app-store-scraper не требует ключей)

# Настройки
LOG_LEVEL=info
CACHE_TTL_HOURS=24
MAX_LLM_ITERATIONS=10
```

---

## Паттерн обработки ошибок

- Все вызовы LLM — через `llm-client.ts` с exponential backoff (3 попытки)
- Все внешние API — через `cache.ts` (TTL 24 часа по умолчанию)
- Ошибки агента логируются через `pino`, агент переходит в статус `error`
- Coordinator получает уведомление об ошибке и может перезапустить агента

---

## Связанные документы

- [ADR-001: Команда агентов](./ADR-001-multi-agent-dev-team.md)
- [BDR-001: Бизнес-решение](../../business/decisions/BDR-001-ai-agents-for-product-development.md)
- [ROADMAP.md](../../../ROADMAP.md)
