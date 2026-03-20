import { Critic } from '../critic.js';
import { NotionTool } from '../../src/tools/notion.js';
import { TelegramTool } from '../../src/tools/telegram.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/tools/telegram.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');

describe('Critic', () => {
  let critic: Critic;
  let mockNotionTool: jest.Mocked<NotionTool>;
  let mockTelegramTool: jest.Mocked<TelegramTool>;
  let mockAgentRunner: jest.Mocked<AgentRunner>;
  let mockLLMClient: jest.Mocked<LLMClient>;

  beforeEach(() => {
    mockNotionTool = mock<NotionTool>();
    mockTelegramTool = mock<TelegramTool>();
    mockAgentRunner = mock<AgentRunner>();
    mockLLMClient = mock<LLMClient>();

    (NotionTool as jest.Mock).mockReturnValue(mockNotionTool);
    (TelegramTool as jest.Mock).mockReturnValue(mockTelegramTool);
    (AgentRunner as jest.Mock).mockReturnValue(mockAgentRunner);
    (LLMClient as jest.Mock).mockReturnValue(mockLLMClient);

    critic = new Critic();
  });

  it('should initialize with correct config', () => {
    const config = critic.configuration;
    expect(config.role).toBe('critic');
    expect(config.systemPrompt).toContain('Ты — Критик');
    expect(config.tools).toHaveLength(0);
  });

  it('should process pending reviews', async () => {
    const pendingPost: BoardPost = {
      id: 'post-1',
      title: 'Test Post',
      content: 'Test Content',
      author: 'market-scout',
      status: 'in-review',
      type: 'research',
      reviewers: ['critic'],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.getPendingReviews.mockResolvedValue([pendingPost]);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'Review content. Вердикт: ОДОБРЕНО',
    });

    const result = await critic.run({ task: 'Review pending posts' });

    expect(mockNotionTool.getPendingReviews).toHaveBeenCalledWith({ reviewerRole: 'critic' });
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: critic,
        task: expect.stringContaining('Review this post'),
      }),
    );
    expect(mockNotionTool.addComment).toHaveBeenCalledWith({
      postId: 'post-1',
      comment: {
        author: 'critic',
        content: expect.stringContaining('Review content'),
        type: 'review',
      },
    });
    expect(mockNotionTool.updatePostStatus).toHaveBeenCalledWith({
      postId: 'post-1',
      status: 'approved',
    });
    expect(mockTelegramTool.sendNotification).toHaveBeenCalled();
    expect(result.output).toContain('Reviewed 1 posts');
  });

  it('should handle needs-revision verdict', async () => {
    const pendingPost: BoardPost = {
      id: 'post-2',
      title: 'Bad Post',
      content: 'Bad Content',
      author: 'market-scout',
      status: 'in-review',
      type: 'research',
      reviewers: ['critic'],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.getPendingReviews.mockResolvedValue([pendingPost]);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'Review content. Вердикт: ТРЕБУЕТ ДОРАБОТКИ',
    });

    await critic.run({ task: 'Review pending posts' });

    expect(mockNotionTool.updatePostStatus).toHaveBeenCalledWith({
      postId: 'post-2',
      status: 'needs-revision',
    });
    expect(mockTelegramTool.sendNotification).not.toHaveBeenCalled();
  });

  it('should handle rejected verdict', async () => {
    const pendingPost: BoardPost = {
      id: 'post-3',
      title: 'Worst Post',
      content: 'Worst Content',
      author: 'market-scout',
      status: 'in-review',
      type: 'research',
      reviewers: ['critic'],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.getPendingReviews.mockResolvedValue([pendingPost]);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'Review content. Вердикт: ОТКЛОНЕНО',
    });

    await critic.run({ task: 'Review pending posts' });

    expect(mockNotionTool.updatePostStatus).toHaveBeenCalledWith({
      postId: 'post-3',
      status: 'rejected',
    });
  });

  it('should handle no pending reviews', async () => {
    mockNotionTool.getPendingReviews.mockResolvedValue([]);

    const result = await critic.run({ task: 'Review pending posts' });

    expect(result.output).toBe('No pending reviews found.');
    expect(mockAgentRunner.run).not.toHaveBeenCalled();
  });
});
