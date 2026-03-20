import { Client } from '@notionhq/client';
import { BoardPost, PostStatus, PostType, Comment, CommentType } from '../types/board.js';
import { AgentRole } from '../types/agents.js';
import { createLogger } from '../utils/logger.js';

/**
 * Инструмент для работы с Notion API.
 * Позволяет создавать, читать и обновлять публикации на доске агентов.
 */
export class NotionTool {
  private readonly client: Client;
  private readonly databaseId: string;
  private readonly logger = createLogger({ name: 'notion-tool' });

  constructor() {
    const apiKey = process.env.NOTION_API_KEY;
    const databaseId = process.env.NOTION_DATABASE_ID;

    if (!apiKey || !databaseId) {
      this.logger.warn('NOTION_API_KEY or NOTION_DATABASE_ID is not set');
    }

    this.client = new Client({ auth: apiKey });
    this.databaseId = databaseId || '';
  }

  /**
   * Создаёт новую публикацию на доске.
   *
   * @param params - Параметры создания публикации
   * @returns Созданная публикация с заполненным ID и notionPageId
   */
  async createPost(params: {
    post: Omit<BoardPost, 'id' | 'createdAt' | 'updatedAt' | 'notionPageId' | 'comments'>;
  }): Promise<BoardPost> {
    const { post } = params;
    this.logger.info({ title: post.title, type: post.type }, 'Creating new post in Notion');

    try {
      const response = await this.client.pages.create({
        parent: { database_id: this.databaseId },
        properties: {
          Name: {
            title: [
              {
                text: {
                  content: post.title,
                },
              },
            ],
          },
          Type: {
            select: {
              name: post.type,
            },
          },
          Author: {
            select: {
              name: post.author,
            },
          },
          Status: {
            status: {
              name: post.status,
            },
          },
          Reviewers: {
            multi_select: post.reviewers.map((reviewer) => ({ name: reviewer })),
          },
        },
        children: [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: {
              rich_text: [
                {
                  text: {
                    content: post.content.substring(0, 2000), // Notion limit per block
                  },
                },
              ],
            },
          },
        ],
      });

      // Type guard to ensure we have the full response
      if (!('created_time' in response)) {
        throw new Error('Failed to get created_time from Notion response');
      }

      const newPost: BoardPost = {
        ...post,
        id: response.id, // Use Notion ID as internal ID for simplicity, or generate UUID
        notionPageId: response.id,
        createdAt: new Date(response.created_time),
        updatedAt: new Date(response.last_edited_time),
        comments: [],
      };

      this.logger.info({ postId: newPost.id }, 'Post created successfully');
      return newPost;
    } catch (error) {
      this.logger.error({ error }, 'Failed to create post in Notion');
      throw error;
    }
  }

  /**
   * Обновляет статус публикации.
   *
   * @param params - ID публикации и новый статус
   */
  async updatePostStatus(params: { postId: string; status: PostStatus }): Promise<void> {
    const { postId, status } = params;
    this.logger.info({ postId, status }, 'Updating post status');

    try {
      await this.client.pages.update({
        page_id: postId,
        properties: {
          Status: {
            status: {
              name: status,
            },
          },
        },
      });
      this.logger.info({ postId }, 'Post status updated');
    } catch (error) {
      this.logger.error({ error, postId }, 'Failed to update post status');
      throw error;
    }
  }

  /**
   * Добавляет комментарий к публикации.
   *
   * @param params - ID публикации и данные комментария
   * @returns Созданный комментарий
   */
  async addComment(params: {
    postId: string;
    comment: Omit<Comment, 'id' | 'createdAt'>;
  }): Promise<Comment> {
    const { postId, comment } = params;
    this.logger.info({ postId, author: comment.author }, 'Adding comment to post');

    try {
      // Notion comments API requires page_id or discussion_id
      // We'll format the comment content to include author and type
      const content = `[${comment.type}] ${comment.author}: ${comment.content}`;

      const response = await this.client.comments.create({
        parent: { page_id: postId },
        rich_text: [
          {
            text: {
              content: content,
            },
          },
        ],
      });

      if (!('created_time' in response)) {
        throw new Error('Failed to get created_time from Notion response');
      }

      const newComment: Comment = {
        ...comment,
        id: response.id,
        createdAt: new Date(response.created_time),
      };

      this.logger.info({ commentId: newComment.id }, 'Comment added successfully');
      return newComment;
    } catch (error) {
      this.logger.error({ error, postId }, 'Failed to add comment');
      throw error;
    }
  }

  /**
   * Получает публикацию по ID.
   *
   * @param params - ID публикации (Notion Page ID)
   * @returns Публикация или null, если не найдена
   */
  async getPost(params: { postId: string }): Promise<BoardPost | null> {
    const { postId } = params;
    this.logger.debug({ postId }, 'Fetching post');

    try {
      // 1. Get page properties
      const page = await this.client.pages.retrieve({ page_id: postId });

      if (!('properties' in page)) {
        this.logger.warn({ postId }, 'Page properties not found');
        return null;
      }

      // 2. Get page content (blocks)
      const blocks = await this.client.blocks.children.list({ block_id: postId });
      const content = blocks.results
        .map((block) => {
          if (
            'type' in block &&
            block.type === 'paragraph' &&
            block.paragraph.rich_text.length > 0
          ) {
            return block.paragraph.rich_text.map((t) => t.plain_text).join('');
          }
          return '';
        })
        .join('\n');

      // 3. Get comments
      const commentsResponse = await this.client.comments.list({ block_id: postId });
      const comments: Comment[] = commentsResponse.results
        .map((c) => {
          if (!('rich_text' in c)) return null;

          const text = c.rich_text.map((t) => t.plain_text).join('');
          // Try to parse author and type from text if we formatted it like "[type] author: content"
          // This is a simplification. In a real app, we might store metadata differently.
          const match = text.match(/^\[(.*?)\] (.*?): (.*)$/s);

          let type: CommentType = 'question';
          let author: AgentRole = 'coordinator'; // Default fallback
          let content = text;

          if (match) {
            type = match[1] as CommentType;
            author = match[2] as AgentRole;
            content = match[3];
          }

          return {
            id: c.id,
            author,
            type,
            content,
            createdAt: new Date(c.created_time),
          };
        })
        .filter((c): c is Comment => c !== null);

      // Map properties
      const props = page.properties as Record<
        string,
        {
          type?: string;
          select?: { name: string };
          multi_select?: Array<{ name: string }>;
          title?: Array<{ plain_text: string }>;
          status?: { name: string };
        }
      >;

      const post: BoardPost = {
        id: page.id,
        notionPageId: page.id,
        type: props.Type?.select?.name as PostType,
        author: props.Author?.select?.name as AgentRole,
        title: props.Name?.title?.[0]?.plain_text || '',
        status: props.Status?.status?.name as PostStatus,
        reviewers: props.Reviewers?.multi_select?.map((r) => r.name as AgentRole) || [],
        content,
        comments,
        createdAt: new Date(page.created_time),
        updatedAt: new Date(page.last_edited_time),
      };

      return post;
    } catch (error) {
      this.logger.error({ error, postId }, 'Failed to fetch post');
      return null;
    }
  }

  /**
   * Возвращает список публикаций с фильтрацией.
   *
   * @param params - Параметры фильтрации
   * @returns Список публикаций
   */
  async listPosts(params: {
    status?: PostStatus;
    type?: PostType;
    limit?: number;
  }): Promise<BoardPost[]> {
    const { status, type, limit = 10 } = params;
    this.logger.info({ status, type, limit }, 'Listing posts');

    try {
      const filter: Record<string, unknown[]> = {
        and: [],
      };

      if (status) {
        filter.and.push({
          property: 'Status',
          status: {
            equals: status,
          },
        });
      }

      if (type) {
        filter.and.push({
          property: 'Type',
          select: {
            equals: type,
          },
        });
      }

      const queryParams: Record<string, unknown> = {
        database_id: this.databaseId,
        page_size: limit,
      };

      if (filter.and.length > 0) {
        queryParams.filter = filter;
      }

      const response = await (
        this.client.databases as unknown as {
          query: (params: unknown) => Promise<{ results: Array<{ id: string }> }>;
        }
      ).query(queryParams);

      const posts = await Promise.all(
        response.results.map(async (page: { id: string }) => {
          return this.getPost({ postId: page.id });
        }),
      );

      return posts.filter((p: BoardPost | null): p is BoardPost => p !== null);
    } catch (error) {
      this.logger.error({ error }, 'Failed to list posts');
      throw error;
    }
  }

  /**
   * Возвращает публикации, ожидающие ревью от конкретного агента.
   *
   * @param params - Роль агента-ревьюера
   * @returns Список публикаций
   */
  async getPendingReviews(params: { reviewerRole: AgentRole }): Promise<BoardPost[]> {
    const { reviewerRole } = params;
    this.logger.info({ reviewerRole }, 'Getting pending reviews');

    try {
      const response = await (
        this.client.databases as unknown as {
          query: (params: unknown) => Promise<{ results: Array<{ id: string }> }>;
        }
      ).query({
        database_id: this.databaseId,
        filter: {
          and: [
            {
              property: 'Status',
              status: {
                equals: 'in-review',
              },
            },
            {
              property: 'Reviewers',
              multi_select: {
                contains: reviewerRole,
              },
            },
          ],
        },
      });

      const posts = await Promise.all(
        response.results.map((page: { id: string }) => this.getPost({ postId: page.id })),
      );

      return posts.filter((p: BoardPost | null): p is BoardPost => p !== null);
    } catch (error) {
      this.logger.error({ error, reviewerRole }, 'Failed to get pending reviews');
      throw error;
    }
  }
}
