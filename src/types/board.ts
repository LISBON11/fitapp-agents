import { AgentRole } from './agents.js';

/**
 * Типы публикаций на доске.
 */
export type PostType = 'research' | 'feature-list' | 'ux-brief' | 'backlog' | 'task';

/**
 * Статусы публикации.
 */
export type PostStatus = 'published' | 'in-review' | 'approved' | 'rejected' | 'needs-revision';

/**
 * Типы комментариев.
 */
export type CommentType = 'review' | 'brainstorm' | 'question' | 'approval' | 'rejection';

/**
 * Комментарий к публикации.
 */
export interface Comment {
  /** Уникальный ID комментария */
  readonly id: string;
  /** Автор комментария */
  readonly author: AgentRole;
  /** Текст комментария */
  readonly content: string;
  /** Тип комментария */
  readonly type: CommentType;
  /** Дата создания */
  readonly createdAt: Date;
}

/**
 * Публикация на доске агентов.
 */
export interface BoardPost {
  /** Уникальный ID публикации */
  readonly id: string;
  /** Тип публикации */
  readonly type: PostType;
  /** Автор публикации */
  readonly author: AgentRole;
  /** Заголовок */
  readonly title: string;
  /** Основное содержание */
  readonly content: string;
  /** Текущий статус */
  readonly status: PostStatus;
  /** Список агентов, которые должны провести ревью */
  readonly reviewers: AgentRole[];
  /** Комментарии к публикации */
  readonly comments: Comment[];
  /** ID страницы в Notion (если опубликовано) */
  readonly notionPageId?: string;
  /** Дата создания */
  readonly createdAt: Date;
  /** Дата последнего обновления */
  readonly updatedAt: Date;
}
