import { BaseAgent } from './base-agent.js';
import { AgentRunResult, AgentRole } from '../src/types/agents.js';
import { AppStoreTool } from '../src/tools/app-store.js';
import { WebSearchTool } from '../src/tools/web-search.js';
import { AgentRunner } from '../src/utils/agent-runner.js';

export class MarketScout extends BaseAgent {
  private readonly appStoreTool: AppStoreTool;
  private readonly webSearchTool: WebSearchTool;

  constructor() {
    super({
      config: {
        role: 'market-scout',
        systemPrompt: `Ты — Разведчик, специалист по конкурентному анализу фитнес-приложений.

Твоя задача: собрать полный профиль конкурентов в категории gym/workout tracker.

Для каждого конкурента собери:
1. Метаданные из App Store: рейтинг, количество отзывов, описание
2. Топ-5 позитивных отзывов (что хвалят)
3. Топ-5 негативных отзывов (на что жалуются)
4. Веб-поиск: что пишут о приложении на Reddit и в обзорах
5. Ключевые фичи из описания

Формат отчёта:
## [Название приложения]
- Рейтинг: X/5 (N отзывов)
- Ключевые фичи: ...
- Хвалят за: ...
- Ругают за: ...
- Инсайты для нашего приложения: ...

В конце: Сравнительная матрица и топ-3 незакрытые боли пользователей.`,
        tools: [
          {
            name: 'search_app_store',
            description: 'Search for apps in the App Store',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query (e.g. "gym tracker")' },
                country: { type: 'string', description: 'Country code (default: "us")' },
              },
              required: ['query'],
            },
          },
          {
            name: 'get_app_reviews',
            description: 'Get reviews for an app from the App Store',
            parameters: {
              type: 'object',
              properties: {
                appId: { type: 'string', description: 'App ID' },
                country: { type: 'string', description: 'Country code (default: "us")' },
              },
              required: ['appId'],
            },
          },
          {
            name: 'search_web',
            description: 'Search the web for information',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query' },
              },
              required: ['query'],
            },
          },
          {
            name: 'search_reddit',
            description: 'Search Reddit for discussions',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string', description: 'Search query' },
              },
              required: ['query'],
            },
          },
        ],
      },
    });

    this.appStoreTool = new AppStoreTool();
    this.webSearchTool = new WebSearchTool();
  }

  async run(params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info({ task: params.task }, 'Starting Market Scout run');

    const runner = new AgentRunner();
    const result = await runner.run({
      agent: this,
      task: params.task,
      context: params.context,
      toolExecutors: {
        search_app_store: async (args) => {
          return this.appStoreTool.searchApps({
            query: args.query as string,
            country: args.country as string,
          });
        },
        get_app_reviews: async (args) => {
          const appId = args.appId as string;
          const country = args.country as string;
          const [positive, negative] = await Promise.all([
            this.appStoreTool.getTopPositiveReviews({ appId, country, limit: 5 }),
            this.appStoreTool.getTopNegativeReviews({ appId, country, limit: 5 }),
          ]);
          return { positive, negative };
        },
        search_web: async (args) => {
          return this.webSearchTool.search({
            query: args.query as string,
          });
        },
        search_reddit: async (args) => {
          return this.webSearchTool.searchReddit({
            query: args.query as string,
          });
        },
      },
    });

    if (result.success && result.output) {
      await this.publishToBoard({
        type: 'research',
        title: `Market Research: ${params.task.slice(0, 50)}...`,
        content: result.output,
        reviewers: ['product-analyst', 'ux-advisor', 'critic'],
      });
    }

    return result;
  }
}
