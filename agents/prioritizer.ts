import { BaseAgent } from './base-agent.js';
import { AgentRunResult } from '../src/types/agents.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

export class Prioritizer extends BaseAgent {
  constructor() {
    super({
      config: {
        role: 'prioritizer',
        systemPrompt: `Ты — Приоритизатор для фитнес-приложения. Расставляешь приоритеты в бэклоге.

Используй матрицу Impact × Effort × Risk:
- Impact (1-10): насколько сильно фича влияет на ключевые метрики
- Effort (1-10): сложность реализации (1 = легко, 10 = очень сложно)
- Risk (1-10): риск провала или ненужности (1 = низкий, 10 = высокий)
- Score = Impact / (Effort × Risk) × 100

Определи MVP: минимальный набор фич для первого релиза.

Формат бэклога:
| # | Фича | Impact | Effort | Risk | Score | MVP? |
|---|------|--------|--------|------|-------|------|
| 1 | ...  | 9      | 3      | 2    | 150   | ✅   |`,
        tools: [],
      },
    });
  }

  async run(_params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting Prioritizer run');

    // 1. Get approved feature lists and UX briefs
    const [featureLists, uxBriefs] = await Promise.all([
      this.notionTool.listPosts({ type: 'feature-list', status: 'approved' }),
      this.notionTool.listPosts({ type: 'ux-brief', status: 'approved' }),
    ]);

    this.logger.info(
      { featureLists: featureLists.length, uxBriefs: uxBriefs.length },
      'Found approved posts',
    );

    if (featureLists.length === 0) {
      return { success: true, output: 'No approved feature lists found.' };
    }

    // Check existing backlogs to avoid duplicates
    const existingBacklogs = await this.notionTool.listPosts({ type: 'backlog' });

    let processedCount = 0;
    const runner = new AgentRunner();

    for (const list of featureLists) {
      // Skip if already processed
      const alreadyProcessed = existingBacklogs.some((backlog) =>
        backlog.content.includes(`Based on feature list: ${list.title}`),
      );
      if (alreadyProcessed) {
        this.logger.info({ listId: list.id }, 'Skipping already processed feature list');
        continue;
      }

      // Find corresponding UX brief
      const brief = uxBriefs.find((b) => b.title === `UX Brief: ${list.title}`);
      const briefContent = brief ? `\n\nUX Brief:\n${brief.content}` : '';

      this.logger.info({ listId: list.id, title: list.title }, 'Prioritizing features');

      // 2. Run LLM analysis
      const result = await runner.run({
        agent: this,
        task: `Prioritize features from this list.${brief ? ' Consider the UX brief as well.' : ''}\n\nFeature List: ${list.title}\n\nContent:\n${list.content}${briefContent}`,
        toolExecutors: {},
      });

      if (!result.success || !result.output) {
        this.logger.error(
          { listId: list.id, error: result.error },
          'Failed to prioritize features',
        );
        continue;
      }

      // 3. Publish backlog
      await this.publishToBoard({
        type: 'backlog',
        title: `Backlog: ${list.title}`,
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
