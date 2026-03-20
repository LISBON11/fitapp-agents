import { BaseAgent } from './base-agent.js';
import { AgentRunResult } from '../src/types/agents.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

export class ProductAnalyst extends BaseAgent {
  constructor() {
    super({
      config: {
        role: 'product-analyst',
        systemPrompt: `Ты — Продуктовый аналитик для фитнес-приложения.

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
- Уникальность: [есть ли у конкурентов]`,
        tools: [],
      },
    });
  }

  async run(_params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting Product Analyst run');

    // 1. Get approved research
    const researchPosts = await this.notionTool.listPosts({ type: 'research', status: 'approved' });
    this.logger.info({ count: researchPosts.length }, 'Found approved research posts');

    if (researchPosts.length === 0) {
      return { success: true, output: 'No approved research found.' };
    }

    // Check existing feature lists to avoid duplicates
    const existingFeatureLists = await this.notionTool.listPosts({ type: 'feature-list' });

    let processedCount = 0;
    const runner = new AgentRunner();

    for (const research of researchPosts) {
      // Skip if already processed (simple check by title reference)
      const alreadyProcessed = existingFeatureLists.some((list) =>
        list.content.includes(`Based on research: ${research.title}`),
      );
      if (alreadyProcessed) {
        this.logger.info({ researchId: research.id }, 'Skipping already processed research');
        continue;
      }

      this.logger.info({ researchId: research.id, title: research.title }, 'Analyzing research');

      // 2. Run LLM analysis
      const result = await runner.run({
        agent: this,
        task: `Analyze this research and propose features.\n\nResearch Title: ${research.title}\n\nContent:\n${research.content}`,
        toolExecutors: {},
      });

      if (!result.success || !result.output) {
        this.logger.error(
          { researchId: research.id, error: result.error },
          'Failed to analyze research',
        );
        continue;
      }

      // 3. Publish feature list
      await this.publishToBoard({
        type: 'feature-list',
        title: `Features based on: ${research.title}`,
        content: `Based on research: ${research.title}\n\n${result.output}`,
        reviewers: ['ux-advisor', 'prioritizer', 'critic'],
      });

      processedCount++;
    }

    return {
      success: true,
      output: `Processed ${processedCount} research posts.`,
    };
  }
}
