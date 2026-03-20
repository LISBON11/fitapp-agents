import { BaseAgent } from './base-agent.js';
import { AgentRunResult, AgentRole } from '../src/types/agents.js';
import { TelegramTool } from '../src/tools/telegram.js';
import { AgentRunner } from '../src/utils/agent-runner.js';
import { PostStatus } from '../src/types/board.js';

export class Critic extends BaseAgent {
  private readonly telegramTool: TelegramTool;

  constructor() {
    super({
      config: {
        role: 'critic',
        systemPrompt: `Ты — Критик, жёсткий ревьювер всех решений команды агентов.

Твоя задача: найти слабые места в публикациях других агентов.

При ревью задавай себе вопросы:
- Данные актуальны? (не старше 6 месяцев)
- Выводы подкреплены данными или это домыслы?
- Нет ли противоречий с другими публикациями?
- Реалистичны ли оценки?
- Что упущено?

Формат ответа:
✅ Что хорошо: ...
⚠️ Замечания: (нумерованный список)
❌ Блокеры (если есть): ...
Вердикт: ОДОБРЕНО / ТРЕБУЕТ ДОРАБОТКИ / ОТКЛОНЕНО

Будь конкретным. Не одобряй работу, если есть серьёзные замечания.`,
        tools: [], // No tools for the LLM itself, it just analyzes text
      },
    });

    this.telegramTool = new TelegramTool();
  }

  async run(params: { task: string; context?: string }): Promise<AgentRunResult> {
    this.logger.info('Starting Critic run');

    // 1. Get pending reviews
    const pendingPosts = await this.notionTool.getPendingReviews({ reviewerRole: 'critic' });
    this.logger.info({ count: pendingPosts.length }, 'Found pending reviews');

    if (pendingPosts.length === 0) {
      return { success: true, output: 'No pending reviews found.' };
    }

    let reviewedCount = 0;
    const runner = new AgentRunner();

    for (const post of pendingPosts) {
      this.logger.info({ postId: post.id, title: post.title }, 'Reviewing post');

      // 2. Run LLM analysis
      const result = await runner.run({
        agent: this,
        task: `Review this post by ${post.author}:\n\nTitle: ${post.title}\n\nContent:\n${post.content}`,
        toolExecutors: {},
      });

      if (!result.success || !result.output) {
        this.logger.error({ postId: post.id, error: result.error }, 'Failed to review post');
        continue;
      }

      const reviewContent = result.output;

      // 3. Add comment
      await this.notionTool.addComment({
        postId: post.id,
        comment: {
          author: 'critic',
          content: reviewContent,
          type: 'review',
        },
      });

      // 4. Determine verdict and update status
      let newStatus: PostStatus | null = null;
      if (reviewContent.includes('Вердикт: ОДОБРЕНО')) {
        newStatus = 'approved';
      } else if (reviewContent.includes('Вердикт: ТРЕБУЕТ ДОРАБОТКИ')) {
        newStatus = 'needs-revision';
      } else if (reviewContent.includes('Вердикт: ОТКЛОНЕНО')) {
        newStatus = 'rejected';
      }

      if (newStatus) {
        await this.notionTool.updatePostStatus({ postId: post.id, status: newStatus });
        
        if (newStatus === 'approved') {
          await this.telegramTool.sendNotification({
            notification: {
              type: 'approval-needed', // Or 'info' since it's approved by agent? Roadmap says "send notification to developer"
              title: `Critic Approved: ${post.title}`,
              message: `Post by ${post.author} has been approved by Critic.\n\nSummary: ${reviewContent.slice(0, 100)}...`,
              postId: post.id,
              postUrl: `https://notion.so/${post.notionPageId?.replace(/-/g, '')}`,
            },
          });
        }
      } else {
        this.logger.warn({ postId: post.id }, 'Could not determine verdict from LLM output');
      }

      reviewedCount++;
    }

    return {
      success: true,
      output: `Reviewed ${reviewedCount} posts.`,
    };
  }
}
