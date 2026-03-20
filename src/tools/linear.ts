import { LinearClient } from '@linear/sdk';
import { createLogger } from '../utils/logger.js';

/**
 * Задача в Linear.
 */
export interface LinearIssue {
  id: string;
  title: string;
  description?: string;
  priority: number;
  labels: string[];
  url: string;
}

/**
 * Параметры создания задачи.
 */
export interface CreateIssueParams {
  title: string;
  description?: string;
  priority?: 0 | 1 | 2 | 3 | 4;
  labelNames?: string[];
  parentId?: string;
}

/**
 * Лейбл в Linear.
 */
export interface LinearLabel {
  id: string;
  name: string;
  color?: string;
}

/**
 * Инструмент для работы с Linear.
 */
export class LinearTool {
  private readonly logger = createLogger({ name: 'linear-tool' });
  private readonly client: LinearClient;
  private readonly teamId: string;

  constructor() {
    const apiKey = process.env.LINEAR_API_KEY;
    this.teamId = process.env.LINEAR_TEAM_ID || '';

    if (!apiKey || !this.teamId) {
      this.logger.warn(
        'LINEAR_API_KEY or LINEAR_TEAM_ID not set. Linear operations will fail.',
      );
    }

    this.client = new LinearClient({ apiKey });
  }

  /**
   * Создаёт задачу в Linear.
   */
  async createIssue(params: { issue: CreateIssueParams }): Promise<LinearIssue> {
    const { issue } = params;
    this.logger.info({ title: issue.title }, 'Creating Linear issue');

    try {
      const labelIds: string[] = [];
      if (issue.labelNames && issue.labelNames.length > 0) {
        for (const name of issue.labelNames) {
          const label = await this.getOrCreateLabel({ name });
          labelIds.push(label.id);
        }
      }

      const response = await this.client.createIssue({
        teamId: this.teamId,
        title: issue.title,
        description: issue.description || undefined,
        priority: issue.priority,
        labelIds: labelIds.length > 0 ? labelIds : undefined,
        parentId: issue.parentId,
      });

      const createdIssue = await response.issue;
      if (!createdIssue) {
        throw new Error('Failed to create issue');
      }

      const result: LinearIssue = {
        id: createdIssue.id,
        title: createdIssue.title,
        description: createdIssue.description || undefined,
        priority: createdIssue.priority,
        labels: issue.labelNames || [],
        url: createdIssue.url,
      };

      this.logger.info({ issueId: result.id }, 'Linear issue created');
      return result;
    } catch (error) {
      this.logger.error({ error }, 'Error creating Linear issue');
      throw error;
    }
  }

  /**
   * Создаёт подзадачу.
   */
  async createSubIssue(params: {
    parentId: string;
    issue: CreateIssueParams;
  }): Promise<LinearIssue> {
    return this.createIssue({
      issue: {
        ...params.issue,
        parentId: params.parentId,
      },
    });
  }

  /**
   * Получает или создаёт лейбл.
   */
  async getOrCreateLabel(params: { name: string; color?: string }): Promise<LinearLabel> {
    const { name, color } = params;

    try {
      // Ищем существующий лейбл
      const labels = await this.client.issueLabels({
        filter: {
          name: { eq: name },
          team: { id: { eq: this.teamId } },
        },
      });

      if (labels.nodes.length > 0) {
        const label = labels.nodes[0];
        return {
          id: label.id,
          name: label.name,
          color: label.color,
        };
      }

      // Создаём новый лейбл
      this.logger.info({ name }, 'Creating new Linear label');
      const response = await this.client.createIssueLabel({
        teamId: this.teamId,
        name,
        color,
      });

      const newLabel = await response.issueLabel;
      if (!newLabel) {
        throw new Error('Failed to create label');
      }

      return {
        id: newLabel.id,
        name: newLabel.name,
        color: newLabel.color,
      };
    } catch (error) {
      this.logger.error({ error, name }, 'Error getting/creating label');
      throw error;
    }
  }

  /**
   * Возвращает список задач.
   */
  async listIssues(params: { labelName?: string; limit?: number }): Promise<LinearIssue[]> {
    const { labelName, limit = 10 } = params;
    this.logger.info({ labelName, limit }, 'Listing Linear issues');

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let filter: any = {
        team: { id: { eq: this.teamId } },
      };

      if (labelName) {
        filter = {
          ...filter,
          labels: {
            some: {
              name: { eq: labelName },
            },
          },
        };
      }

      const issues = await this.client.issues({
        filter,
        first: limit,
      });

      const result: LinearIssue[] = [];

      for (const issue of issues.nodes) {
        const labels = await issue.labels();
        result.push({
          id: issue.id,
          title: issue.title,
          description: issue.description || undefined,
          priority: issue.priority,
          labels: labels.nodes.map((l) => l.name),
          url: issue.url,
        });
      }

      return result;
    } catch (error) {
      this.logger.error({ error }, 'Error listing Linear issues');
      throw error;
    }
  }
}
