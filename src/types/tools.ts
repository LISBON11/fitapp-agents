/**
 * Определение инструмента, который может использовать агент.
 */
export interface ToolDefinition {
  /** Имя инструмента */
  readonly name: string;
  /** Описание того, что делает инструмент */
  readonly description: string;
  /** JSON Schema параметров инструмента */
  readonly parameters: Record<string, unknown>;
}

/**
 * Результат выполнения инструмента.
 */
export interface ToolResult {
  /** Имя выполненного инструмента */
  readonly toolName: string;
  /** Результат выполнения (обычно объект или строка) */
  readonly result: unknown;
  /** Ошибка, если выполнение не удалось */
  readonly error?: string;
}

/**
 * Вызов инструмента от LLM.
 */
export interface ToolCall {
  /** Уникальный ID вызова */
  readonly id: string;
  /** Имя вызываемого инструмента */
  readonly name: string;
  /** Аргументы для вызова */
  readonly arguments: Record<string, unknown>;
}
