import { MarketScout } from '../agents/market-scout.js';
import { ProductAnalyst } from '../agents/product-analyst.js';
import { UXAdvisor } from '../agents/ux-advisor.js';
import { Prioritizer } from '../agents/prioritizer.js';
import { TaskWriter } from '../agents/task-writer.js';
import { NotionTool } from '../src/tools/notion.js';
import { TelegramTool } from '../src/tools/telegram.js';
import { createLogger } from '../src/utils/logger.js';
import { PostType, BoardPost } from '../src/types/board.js';

/**
 * Pipeline для проведения исследования и создания задач.
 * Связывает агентов: MarketScout -> ProductAnalyst -> UXAdvisor -> Prioritizer -> TaskWriter.
 */
export class ResearchPipeline {
  private readonly logger = createLogger({ name: 'research-pipeline' });
  private readonly notionTool = new NotionTool();
  private readonly telegramTool = new TelegramTool();

  private readonly marketScout: MarketScout;
  private readonly productAnalyst: ProductAnalyst;
  private readonly uxAdvisor: UXAdvisor;
  private readonly prioritizer: Prioritizer;
  private readonly taskWriter: TaskWriter;

  constructor(params: {
    marketScout: MarketScout;
    productAnalyst: ProductAnalyst;
    uxAdvisor: UXAdvisor;
    prioritizer: Prioritizer;
    taskWriter: TaskWriter;
  }) {
    this.marketScout = params.marketScout;
    this.productAnalyst = params.productAnalyst;
    this.uxAdvisor = params.uxAdvisor;
    this.prioritizer = params.prioritizer;
    this.taskWriter = params.taskWriter;
  }

  /**
   * Запускает полный pipeline исследования.
   */
  async run(params: { competitors?: string[] } = {}): Promise<void> {
    this.logger.info('Starting research pipeline...');
    const competitors = params.competitors || ['Strong', 'Hevy', 'Fitbod'];
    const task = `Исследуй конкурентов: ${competitors.join(', ')}`;

    try {
      // 1. Market Scout
      this.logger.info('Step 1: Market Scout');
      await this.marketScout.run({ task });
      await this.waitForApproval({ postType: 'research' });

      // 2. Product Analyst
      this.logger.info('Step 2: Product Analyst');
      await this.productAnalyst.run({
        task: 'Проанализируй одобренное исследование, предложи фичи',
      });
      await this.waitForApproval({ postType: 'feature-list' });

      // 3. UX Advisor
      this.logger.info('Step 3: UX Advisor');
      await this.uxAdvisor.run({ task: 'Создай UX-брифы для одобренных фич' });
      await this.waitForApproval({ postType: 'ux-brief' });

      // 4. Prioritizer
      this.logger.info('Step 4: Prioritizer');
      await this.prioritizer.run({ task: 'Приоритизируй бэклог' });
      await this.waitForApproval({ postType: 'backlog' });

      // 5. Task Writer
      this.logger.info('Step 5: Task Writer');
      await this.taskWriter.run({ task: 'Создай задачи в Linear' });

      this.logger.info('Research pipeline completed successfully');
      await this.telegramTool.sendNotification({
        notification: {
          type: 'info',
          title: 'Research Pipeline Completed',
          message: 'All steps finished successfully.',
        },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error({ error }, 'Pipeline failed');
      await this.telegramTool.sendNotification({
        notification: {
          type: 'error',
          title: 'Research Pipeline Failed',
          message: errorMessage,
        },
      });
      throw error;
    }
  }

  /**
   * Ждёт появления одобренной публикации нужного типа.
   */
  async waitForApproval(params: {
    postType: PostType;
    timeoutMinutes?: number;
  }): Promise<BoardPost> {
    const { postType, timeoutMinutes = 60 } = params;
    const startTime = Date.now();
    const timeoutMs = timeoutMinutes * 60 * 1000;

    this.logger.info(`Waiting for approval of ${postType}...`);

    while (Date.now() - startTime < timeoutMs) {
      const posts = await this.notionTool.listPosts({
        type: postType,
        status: 'approved',
        limit: 1,
      });
      if (posts.length > 0) {
        const post = posts[0];
        this.logger.info(`Found approved post: ${post.title}`);
        return post;
      }

      await new Promise((resolve) => setTimeout(resolve, 5 * 60 * 1000)); // Check every 5 minutes
    }

    throw new Error(`Timeout waiting for approval of ${postType}`);
  }
}
