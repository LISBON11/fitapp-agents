import { BaseAgent } from '../../agents/base-agent.js';
import { AgentRunResult } from '../types/agents.js';
import { createLogger } from './logger.js';
import { LLMClient, ChatMessage } from './llm-client.js';

/**
 * Класс для запуска агентов и управления циклом выполнения.
 */
export class AgentRunner {
  private readonly logger = createLogger({ name: 'agent-runner' });
  private readonly llmClient = new LLMClient();

  /**
   * Запускает агента для выполнения задачи.
   *
   * @param params - Параметры запуска
   * @returns Результат выполнения
   */
  async run(params: {
    agent: BaseAgent;
    task: string;
    context?: string;
    toolExecutors: Record<string, (args: Record<string, unknown>) => Promise<unknown>>;
  }): Promise<AgentRunResult> {
    const { agent, task, context, toolExecutors } = params;
    const config = agent.configuration;

    this.logger.info({ role: config.role, task }, 'Starting agent run');

    const messages: ChatMessage[] = [
      { role: 'system', content: config.systemPrompt },
      { role: 'user', content: context ? `${context}\n\nTask: ${task}` : task },
    ];

    try {
      const output = await this.llmClient.chat({
        messages,
        tools: config.tools,
        toolExecutor: async (toolCall) => {
          const executor = toolExecutors[toolCall.name];
          if (!executor) {
            throw new Error(`Tool executor not found for: ${toolCall.name}`);
          }
          this.logger.debug(
            { tool: toolCall.name, args: toolCall.arguments },
            'Executing tool',
          );

          try {
            const result = await executor(toolCall.arguments);
            return JSON.stringify(result);
          } catch (error) {
            this.logger.error({ error, tool: toolCall.name }, 'Tool execution failed');
            throw error;
          }
        },
      });

      this.logger.info({ role: config.role }, 'Agent run completed successfully');
      return { success: true, output };
    } catch (error) {
      this.logger.error({ error, role: config.role }, 'Agent run failed');
      return { success: false, output: '', error: String(error) };
    }
  }
}
