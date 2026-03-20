import { BaseAgent } from './base-agent.js';
import { AgentRunResult } from '../src/types/agents.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

export class UXAdvisor extends BaseAgent {
  constructor() {
    super({
      config: {
        role: 'ux-advisor',
        systemPrompt: `Ты — UX Советник для фитнес-приложения. Эксперт по пользовательскому опыту.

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
**Рекомендации**: ...`,
        tools: [],
      },
    });
  }

  async run(_params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting UX Advisor run');

    // 1. Get approved feature lists
    const featureLists = await this.notionTool.listPosts({
      type: 'feature-list',
      status: 'approved',
    });
    this.logger.info({ count: featureLists.length }, 'Found approved feature lists');

    if (featureLists.length === 0) {
      return { success: true, output: 'No approved feature lists found.' };
    }

    // Check existing UX briefs to avoid duplicates
    const existingBriefs = await this.notionTool.listPosts({ type: 'ux-brief' });

    let processedCount = 0;
    const runner = new AgentRunner();

    for (const list of featureLists) {
      // Skip if already processed
      const alreadyProcessed = existingBriefs.some((brief) =>
        brief.content.includes(`Based on feature list: ${list.title}`),
      );
      if (alreadyProcessed) {
        this.logger.info({ listId: list.id }, 'Skipping already processed feature list');
        continue;
      }

      this.logger.info({ listId: list.id, title: list.title }, 'Creating UX brief');

      // 2. Run LLM analysis
      const result = await runner.run({
        agent: this,
        task: `Create UX briefs for these features.\n\nFeature List Title: ${list.title}\n\nContent:\n${list.content}`,
        toolExecutors: {},
      });

      if (!result.success || !result.output) {
        this.logger.error({ listId: list.id, error: result.error }, 'Failed to create UX brief');
        continue;
      }

      // 3. Publish UX brief
      await this.publishToBoard({
        type: 'ux-brief',
        title: `UX Brief: ${list.title}`,
        content: `Based on feature list: ${list.title}\n\n${result.output}`,
        reviewers: ['critic'],
      });

      processedCount++;
    }

    return {
      success: true,
      output: `Processed ${processedCount} feature lists.`,
    };
  }
}
