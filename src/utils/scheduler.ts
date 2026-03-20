import * as cron from 'node-cron';
import { BaseAgent } from '../../agents/base-agent.js';
import { AgentRole, AgentRunResult } from '../types/index.js';
import { createLogger } from './logger.js';

/**
 * Планировщик задач для запуска агентов по расписанию.
 */
export class Scheduler {
  private readonly logger = createLogger({ name: 'scheduler' });
  private readonly agents: Record<AgentRole, BaseAgent>;
  private readonly tasks: cron.ScheduledTask[] = [];

  constructor(params: { agents: Record<AgentRole, BaseAgent> }) {
    this.agents = params.agents;
  }

  /**
   * Запускает планировщик и регистрирует cron-задачи.
   */
  start(): void {
    this.logger.info('Starting scheduler...');

    // Coordinator: каждые 15 минут
    this.scheduleAgent('coordinator', '*/15 * * * *', 'Regular check');

    // Market Scout: раз в день в 09:00
    this.scheduleAgent('market-scout', '0 9 * * *', 'Daily research');

    // Critic: каждые 10 минут
    this.scheduleAgent('critic', '*/10 * * * *', 'Review pending posts');

    this.logger.info(`Scheduler started with ${this.tasks.length} tasks`);
  }

  /**
   * Останавливает все cron-задачи.
   */
  stop(): void {
    this.logger.info('Stopping scheduler...');
    this.tasks.forEach((task) => task.stop());
    this.tasks.length = 0;
    this.logger.info('Scheduler stopped');
  }

  /**
   * Запускает агента немедленно (для триггерного запуска).
   */
  async runAgentNow(params: { agentRole: AgentRole; task: string }): Promise<AgentRunResult> {
    const { agentRole, task } = params;
    const agent = this.agents[agentRole];

    if (!agent) {
      const error = `Agent ${agentRole} not found`;
      this.logger.error(error);
      return { success: false, output: '', error };
    }

    this.logger.info(`Manually triggering agent ${agentRole} with task: ${task}`);
    try {
      const result = await agent.run({ task });
      this.logger.info(
        { success: result.success },
        `Agent ${agentRole} finished manually triggered task`,
      );
      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error running agent ${agentRole}: ${errorMessage}`);
      return { success: false, output: '', error: errorMessage };
    }
  }

  private scheduleAgent(role: AgentRole, schedule: string, taskDescription: string): void {
    const agent = this.agents[role];
    if (!agent) {
      this.logger.warn(`Agent ${role} not found, skipping schedule`);
      return;
    }

    this.logger.info(`Scheduling ${role} with cron: ${schedule}`);
    const task = cron.schedule(schedule, async () => {
      this.logger.info(`Running scheduled task for ${role}: ${taskDescription}`);
      try {
        await agent.run({ task: taskDescription });
      } catch (error) {
        this.logger.error({ error }, `Error in scheduled task for ${role}`);
      }
    });

    this.tasks.push(task);
  }
}
