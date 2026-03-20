import { BaseAgent } from './base-agent.js';
import { AgentRunResult } from '../src/types/agents.js';
import { LinearTool } from '../src/tools/linear.js';
import { TelegramTool } from '../src/tools/telegram.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

export class TaskWriter extends BaseAgent {
  private readonly linearTool: LinearTool;
  private readonly telegramTool: TelegramTool;

  constructor() {
    super({
      config: {
        role: 'task-writer',
        systemPrompt: `Ты — Таск-менеджер. Переводишь одобренные продуктовые решения в конкретные задачи разработки.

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
**Лейблы**: [feature, ux, research, etc.]`,
        tools: [],
      },
    });

    this.linearTool = new LinearTool();
    this.telegramTool = new TelegramTool();
  }

  async run(_params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting Task Writer run');

    // 1. Get approved backlogs
    const backlogs = await this.notionTool.listPosts({ type: 'backlog', status: 'approved' });
    this.logger.info({ count: backlogs.length }, 'Found approved backlogs');

    if (backlogs.length === 0) {
      return { success: true, output: 'No approved backlogs found.' };
    }

    let processedCount = 0;
    const runner = new AgentRunner();

    for (const backlog of backlogs) {
      // Check if already processed by looking for a specific comment
      const comments = backlog.comments || [];
      const alreadyProcessed = comments.some((c) => c.content.includes('Tasks created in Linear'));
      if (alreadyProcessed) {
        this.logger.info({ backlogId: backlog.id }, 'Skipping already processed backlog');
        continue;
      }

      this.logger.info(
        { backlogId: backlog.id, title: backlog.title },
        'Creating tasks for backlog',
      );

      // 2. Run LLM to generate task
      const result = await runner.run({
        agent: this,
        task: `Create a Linear task for this backlog item.\n\nBacklog: ${backlog.title}\n\nContent:\n${backlog.content}\n\nNotion Link: https://notion.so/${backlog.notionPageId?.replace(/-/g, '')}`,
        toolExecutors: {},
      });

      if (!result.success || !result.output) {
        this.logger.error(
          { backlogId: backlog.id, error: result.error },
          'Failed to generate task',
        );
        continue;
      }

      // 3. Parse task and create in Linear
      const taskData = this.parseTask(result.output);
      if (taskData) {
        try {
          const issue = await this.linearTool.createIssue({
            issue: {
              title: taskData.title,
              description: `${taskData.description}\n\n**Acceptance Criteria**:\n${taskData.acceptanceCriteria}\n\n**Links**:\n${taskData.links}`,
              priority: this.mapPriority(taskData.priority),
              labelNames: taskData.labels,
            },
          });

          this.logger.info(
            { issueId: issue.id, issueTitle: issue.title },
            'Created issue in Linear',
          );

          // Mark as processed
          await this.notionTool.addComment({
            postId: backlog.id,
            comment: {
              author: 'task-writer',
              content: `Tasks created in Linear: ${issue.url}`,
              type: 'approval',
            },
          });

          // Notify developer
          await this.telegramTool.sendNotification({
            notification: {
              type: 'agent-completed',
              title: `Task Created: ${issue.title}`,
              message: `Created from backlog: ${backlog.title}\n\nLinear: ${issue.url}`,
              postId: backlog.id,
            },
          });

          processedCount++;
        } catch (error) {
          this.logger.error({ error, backlogId: backlog.id }, 'Failed to create issue in Linear');
        }
      } else {
        this.logger.warn({ backlogId: backlog.id }, 'Failed to parse task from LLM output');
      }
    }

    return {
      success: true,
      output: `Processed ${processedCount} backlogs.`,
    };
  }

  private parseTask(output: string): {
    title: string;
    description: string;
    acceptanceCriteria: string;
    links: string;
    priority: string;
    labels: string[];
  } | null {
    const titleMatch = output.match(/\*\*Название\*\*:\s*(.+)/);
    const descriptionMatch = output.match(
      /\*\*Описание\*\*:\s*([\s\S]*?)(?=\*\*Acceptance Criteria\*\*)/,
    );
    const acMatch = output.match(/\*\*Acceptance Criteria\*\*:\s*([\s\S]*?)(?=\*\*Ссылки\*\*)/);
    const linksMatch = output.match(/\*\*Ссылки\*\*:\s*([\s\S]*?)(?=\*\*Приоритет\*\*)/);
    const priorityMatch = output.match(/\*\*Приоритет\*\*:\s*(.+)/);
    const labelsMatch = output.match(/\*\*Лейблы\*\*:\s*\[(.+)\]/);

    if (!titleMatch) return null;

    return {
      title: titleMatch[1].trim(),
      description: descriptionMatch ? descriptionMatch[1].trim() : '',
      acceptanceCriteria: acMatch ? acMatch[1].trim() : '',
      links: linksMatch ? linksMatch[1].trim() : '',
      priority: priorityMatch ? priorityMatch[1].trim() : 'medium',
      labels: labelsMatch ? labelsMatch[1].split(',').map((l) => l.trim()) : [],
    };
  }

  private mapPriority(priority: string): 0 | 1 | 2 | 3 | 4 {
    const p = priority.toLowerCase();
    if (p.includes('urgent')) return 1;
    if (p.includes('high') || p.includes('высокий')) return 2;
    if (p.includes('medium') || p.includes('средний')) return 3;
    if (p.includes('low') || p.includes('низкий')) return 4;
    return 0; // No priority
  }
}
