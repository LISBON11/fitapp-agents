import fs from 'fs/promises';
import path from 'path';
import { Logger } from 'pino';
import { AgentConfig, AgentRunResult, AgentRole, AgentState } from '../src/types/agents.js';
import { PostType, BoardPost } from '../src/types/board.js';
import { createLogger } from '../src/utils/logger.js';
import { LLMClient } from '../src/utils/llm-client.js';
import { NotionTool } from '../src/tools/notion.js';

/**
 * Базовый абстрактный класс агента.
 */
export abstract class BaseAgent {
  protected readonly config: AgentConfig;
  protected readonly logger: Logger;
  protected readonly llmClient: LLMClient;
  protected readonly notionTool: NotionTool;

  constructor(params: { config: AgentConfig }) {
    this.config = params.config;
    this.logger = createLogger({ name: `agent-${this.config.role}` });
    this.llmClient = new LLMClient();
    this.notionTool = new NotionTool();
  }

  public get configuration(): AgentConfig {
    return this.config;
  }

  /**
   * Основной метод агента — реализуется в каждом агенте.
   */
  abstract run(params: { task: string; context?: string }): Promise<AgentRunResult>;

  /**
   * Загружает состояние агента из data/agents/state/{role}.json.
   */
  protected async loadState(): Promise<AgentState> {
    const statePath = this.getStatePath();
    try {
      const data = await fs.readFile(statePath, 'utf-8');
      return JSON.parse(data) as AgentState;
    } catch (error) {
      // Если файла нет или ошибка чтения, возвращаем начальное состояние
      this.logger.debug({ error }, 'State file not found or invalid, returning initial state');
      return {
        role: this.config.role,
        lastRunAt: null,
        tasksCompleted: 0,
        currentTaskId: null,
      };
    }
  }

  /**
   * Сохраняет состояние агента.
   */
  protected async saveState(params: { state: AgentState }): Promise<void> {
    const statePath = this.getStatePath();
    try {
      await fs.mkdir(path.dirname(statePath), { recursive: true });
      await fs.writeFile(statePath, JSON.stringify(params.state, null, 2), 'utf-8');
      this.logger.debug('State saved');
    } catch (error) {
      this.logger.error({ error }, 'Failed to save state');
      throw error;
    }
  }

  /**
   * Публикует результат на доску.
   */
  protected async publishToBoard(params: {
    type: PostType;
    title: string;
    content: string;
    reviewers: AgentRole[];
  }): Promise<BoardPost> {
    this.logger.info({ title: params.title, type: params.type }, 'Publishing to board');
    
    try {
      const post = await this.notionTool.createPost({
        post: {
          type: params.type,
          title: params.title,
          content: params.content,
          author: this.config.role,
          status: params.reviewers.length > 0 ? 'in-review' : 'published',
          reviewers: params.reviewers,
        },
      });
      
      return post;
    } catch (error) {
      this.logger.error({ error }, 'Failed to publish to board');
      throw error;
    }
  }

  private getStatePath(): string {
    return path.join(process.cwd(), 'data', 'agents', 'state', `${this.config.role}.json`);
  }
}
