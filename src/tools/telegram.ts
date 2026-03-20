import axios from 'axios';
import { createLogger } from '../utils/logger.js';
import { AgentRole } from '../types/agents.js';

/**
 * Типы уведомлений.
 */
export type NotificationType = 'info' | 'warning' | 'error' | 'approval-needed' | 'agent-completed';

/**
 * Структура уведомления.
 */
export interface Notification {
  type: NotificationType;
  title: string;
  message: string;
  postId?: string;
  postUrl?: string;
}

/**
 * Инструмент для отправки уведомлений в Telegram.
 */
export class TelegramTool {
  private readonly logger = createLogger({ name: 'telegram-tool' });
  private readonly botToken: string;
  private readonly chatId: string;

  constructor() {
    this.botToken = process.env.TELEGRAM_BOT_TOKEN || '';
    this.chatId = process.env.TELEGRAM_CHAT_ID || '';

    if (!this.botToken || !this.chatId) {
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set. Notifications will be skipped.',
      );
    }
  }

  /**
   * Отправляет уведомление в Telegram.
   */
  async sendNotification(params: { notification: Notification }): Promise<void> {
    if (!this.botToken || !this.chatId) {
      this.logger.warn('Skipping notification: Telegram credentials missing');
      return;
    }

    const { notification } = params;
    const icon = this.getIcon(notification.type);

    const text = `${icon} *${this.escapeMarkdown(notification.title)}*\n\n${this.escapeMarkdown(
      notification.message,
    )}`;

    const inlineKeyboard = [];
    if (notification.postUrl) {
      inlineKeyboard.push([{ text: 'Open in Notion', url: notification.postUrl }]);
    }

    try {
      await axios.post(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
        chat_id: this.chatId,
        text: text,
        parse_mode: 'MarkdownV2',
        reply_markup:
          inlineKeyboard.length > 0 ? { inline_keyboard: inlineKeyboard } : undefined,
      });
      this.logger.info(
        { title: notification.title, type: notification.type },
        'Notification sent to Telegram',
      );
    } catch (error) {
      this.logger.error({ error }, 'Failed to send Telegram notification');
      // Don't throw, just log error to avoid breaking the agent flow
    }
  }

  /**
   * Отправляет запрос на одобрение.
   */
  async sendApprovalRequest(params: {
    postId: string;
    postTitle: string;
    postUrl: string;
    summary: string;
  }): Promise<void> {
    await this.sendNotification({
      notification: {
        type: 'approval-needed',
        title: `Approval Needed: ${params.postTitle}`,
        message: params.summary,
        postId: params.postId,
        postUrl: params.postUrl,
      },
    });
  }

  /**
   * Отправляет уведомление об ошибке агента.
   */
  async sendAgentError(params: {
    agentRole: AgentRole;
    error: string;
    taskId?: string;
  }): Promise<void> {
    await this.sendNotification({
      notification: {
        type: 'error',
        title: `Agent Error: ${params.agentRole}`,
        message: `Error: ${params.error}\nTask ID: ${params.taskId || 'N/A'}`,
      },
    });
  }

  private getIcon(type: NotificationType): string {
    switch (type) {
      case 'info':
        return '🔵';
      case 'warning':
        return '⚠️';
      case 'error':
        return '🔴';
      case 'approval-needed':
        return '👤';
      case 'agent-completed':
        return '✅';
      default:
        return 'ℹ️';
    }
  }

  private escapeMarkdown(text: string): string {
    // MarkdownV2 requires escaping special characters
    return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
  }
}
