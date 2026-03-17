import OpenAI from 'openai';
import { createLogger } from './logger.js';
import { ToolDefinition, ToolCall, ToolResult } from '../types/tools.js';

const logger = createLogger({ name: 'llm-client' });

const MAX_ITERATIONS = parseInt(process.env.MAX_LLM_ITERATIONS || '5', 10);

export type ChatMessage = OpenAI.Chat.ChatCompletionMessageParam;

/**
 * Клиент для работы с LLM (OpenAI).
 * Реализует повторные попытки при ошибках и цикл вызова инструментов.
 */
export class LLMClient {
  private readonly client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  /**
   * Выполняет запрос к LLM с поддержкой инструментов и повторных попыток.
   *
   * @param params - Параметры запроса
   * @param params.messages - История сообщений
   * @param params.tools - Список доступных инструментов
   * @param params.maxIterations - Максимальное количество итераций (вызовов инструментов)
   * @param params.toolExecutor - Функция для выполнения инструментов
   * @returns Ответ LLM
   */
  async chat(params: {
    messages: ChatMessage[];
    tools?: ToolDefinition[];
    maxIterations?: number;
    toolExecutor?: (toolCall: ToolCall) => Promise<string>;
  }): Promise<string> {
    const {
      messages,
      tools,
      maxIterations = MAX_ITERATIONS,
      toolExecutor,
    } = params;

    let currentMessages = [...messages];
    let iterations = 0;

    while (iterations < maxIterations) {
      iterations++;

      try {
        const response = await this.completionWithRetry(currentMessages, tools);
        const message = response.choices[0].message;

        // Если нет вызовов инструментов, возвращаем контент
        if (!message.tool_calls || message.tool_calls.length === 0) {
          return message.content || '';
        }

        // Если есть вызовы инструментов, но нет исполнителя - ошибка
        if (!toolExecutor) {
          throw new Error('Received tool calls but no toolExecutor provided');
        }

        // Добавляем сообщение с вызовами инструментов в историю
        currentMessages.push(message);

        // Выполняем инструменты
        for (const toolCall of message.tool_calls) {
          if (toolCall.type !== 'function') {
            logger.warn({ toolCall }, 'Unknown tool call type');
            continue;
          }

          logger.debug({ toolCall }, 'Executing tool');
          
          try {
            const result = await toolExecutor({
              id: toolCall.id,
              name: toolCall.function.name,
              arguments: JSON.parse(toolCall.function.arguments),
            });

            // Добавляем результат выполнения в историю
            currentMessages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: result,
            });
          } catch (error) {
            logger.error({ toolCall, error }, 'Tool execution failed');
            currentMessages.push({
              role: 'tool',
              tool_call_id: toolCall.id,
              content: JSON.stringify({ error: (error as Error).message }),
            });
          }
        }
      } catch (error) {
        logger.error({ error }, 'LLM chat failed');
        throw error;
      }
    }

    throw new Error(`Max iterations (${maxIterations}) reached`);
  }

  /**
   * Выполняет запрос к API OpenAI с повторными попытками.
   */
  private async completionWithRetry(
    messages: ChatMessage[],
    tools?: ToolDefinition[],
  ): Promise<OpenAI.Chat.ChatCompletion> {
    const maxRetries = 3;
    const delays = [1000, 2000, 4000];

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        logger.debug({ attempt, messagesCount: messages.length }, 'Calling OpenAI API');
        
        return await this.client.chat.completions.create({
          model: 'gpt-4-turbo-preview', // Или другая модель по умолчанию
          messages,
          tools: tools?.map((t) => ({
            type: 'function',
            function: {
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            },
          })),
          tool_choice: tools && tools.length > 0 ? 'auto' : undefined,
        });
      } catch (error) {
        if (attempt === maxRetries) {
          throw error;
        }
        
        logger.warn({ error, attempt }, 'OpenAI API call failed, retrying...');
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }

    throw new Error('Unreachable code');
  }
}
