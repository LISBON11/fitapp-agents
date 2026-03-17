import { ToolDefinition } from './tools.js';
import type { PostType } from './board.js';

/**
 * Роли агентов в системе.
 */
export type AgentRole =
  | 'coordinator'
  | 'market-scout'
  | 'product-analyst'
  | 'ux-advisor'
  | 'prioritizer'
  | 'critic'
  | 'task-writer';

/**
 * Конфигурация агента.
 */
export interface AgentConfig {
  /** Роль агента */
  readonly role: AgentRole;
  /** Системный промпт для LLM */
  readonly systemPrompt: string;
  /** Список доступных инструментов */
  readonly tools: ToolDefinition[];
  /** Расписание запуска (cron-выражение), если применимо */
  readonly schedule?: string;
  /** Типы публикаций, которые триггерят запуск агента */
  readonly triggerOn?: PostType[];
}

/**
 * Состояние агента, сохраняемое между запусками.
 */
export interface AgentState {
  /** Роль агента */
  readonly role: AgentRole;
  /** Дата последнего запуска */
  readonly lastRunAt: Date | null;
  /** Количество выполненных задач */
  readonly tasksCompleted: number;
  /** ID текущей выполняемой задачи (если есть) */
  readonly currentTaskId: string | null;
}

/**
 * Результат выполнения агента.
 */
export interface AgentRunResult {
  /** Успешно ли выполнена задача */
  readonly success: boolean;
  /** Текстовый вывод агента */
  readonly output: string;
  /** Ошибка, если выполнение не удалось */
  readonly error?: string;
}
