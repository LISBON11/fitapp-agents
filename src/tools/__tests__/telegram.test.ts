import axios from 'axios';
import { TelegramTool } from '../telegram';
import { createLogger } from '../../utils/logger';

jest.mock('axios');
jest.mock('../../utils/logger');

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedCreateLogger = createLogger as jest.Mock;

describe('TelegramTool', () => {
  let tool: TelegramTool;
  const mockLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  };

  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = 'test-token';
    process.env.TELEGRAM_CHAT_ID = 'test-chat-id';
    mockedCreateLogger.mockReturnValue(mockLogger);
    tool = new TelegramTool();
    jest.clearAllMocks();
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  });

  describe('sendNotification', () => {
    it('should send notification successfully', async () => {
      mockedAxios.post.mockResolvedValue({ data: { ok: true } });

      await tool.sendNotification({
        notification: {
          type: 'info',
          title: 'Test Title',
          message: 'Test Message',
        },
      });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://api.telegram.org/bottest-token/sendMessage',
        expect.objectContaining({
          chat_id: 'test-chat-id',
          text: expect.stringContaining('Test Title'),
          parse_mode: 'MarkdownV2',
        }),
      );
      expect(mockLogger.info).toHaveBeenCalled();
    });

    it('should include inline keyboard if postUrl is provided', async () => {
      mockedAxios.post.mockResolvedValue({ data: { ok: true } });

      await tool.sendNotification({
        notification: {
          type: 'info',
          title: 'Test',
          message: 'Test',
          postUrl: 'http://example.com',
        },
      });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          reply_markup: {
            inline_keyboard: [[{ text: 'Open in Notion', url: 'http://example.com' }]],
          },
        }),
      );
    });

    it('should handle errors gracefully', async () => {
      mockedAxios.post.mockRejectedValue(new Error('Network error'));

      await tool.sendNotification({
        notification: {
          type: 'error',
          title: 'Error Title',
          message: 'Error Message',
        },
      });

      expect(mockLogger.error).toHaveBeenCalled();
    });

    it('should skip notification if credentials are missing', async () => {
      delete process.env.TELEGRAM_BOT_TOKEN;
      // Re-instantiate to trigger constructor check (though it logs warning there)
      // But sendNotification also checks
      const toolWithoutToken = new TelegramTool();

      await toolWithoutToken.sendNotification({
        notification: {
          type: 'info',
          title: 'Test',
          message: 'Test',
        },
      });

      expect(mockedAxios.post).not.toHaveBeenCalled();
      expect(mockLogger.warn).toHaveBeenCalled();
    });
  });

  describe('sendApprovalRequest', () => {
    it('should send approval request with correct type', async () => {
      const sendSpy = jest.spyOn(tool, 'sendNotification');
      mockedAxios.post.mockResolvedValue({ data: { ok: true } });

      await tool.sendApprovalRequest({
        postId: '123',
        postTitle: 'Feature',
        postUrl: 'http://notion.so/123',
        summary: 'Please review',
      });

      expect(sendSpy).toHaveBeenCalledWith({
        notification: {
          type: 'approval-needed',
          title: 'Approval Needed: Feature',
          message: 'Please review',
          postId: '123',
          postUrl: 'http://notion.so/123',
        },
      });
    });
  });

  describe('sendAgentError', () => {
    it('should send agent error notification', async () => {
      const sendSpy = jest.spyOn(tool, 'sendNotification');
      mockedAxios.post.mockResolvedValue({ data: { ok: true } });

      await tool.sendAgentError({
        agentRole: 'coordinator',
        error: 'Something went wrong',
        taskId: 'task-1',
      });

      expect(sendSpy).toHaveBeenCalledWith({
        notification: {
          type: 'error',
          title: 'Agent Error: coordinator',
          message: 'Error: Something went wrong\nTask ID: task-1',
        },
      });
    });
  });
});
