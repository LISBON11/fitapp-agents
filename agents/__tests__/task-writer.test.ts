import { TaskWriter } from '../task-writer.js';
import { NotionTool } from '../../src/tools/notion.js';
import { LinearTool } from '../../src/tools/linear.js';
import { TelegramTool } from '../../src/tools/telegram.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/tools/linear.js');
jest.mock('../../src/tools/telegram.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');

describe('TaskWriter', () => {
  let taskWriter: TaskWriter;
  let mockNotionTool: jest.Mocked<NotionTool>;
  let mockLinearTool: jest.Mocked<LinearTool>;
  let mockTelegramTool: jest.Mocked<TelegramTool>;
  let mockAgentRunner: jest.Mocked<AgentRunner>;
  let mockLLMClient: jest.Mocked<LLMClient>;

  beforeEach(() => {
    mockNotionTool = mock<NotionTool>();
    mockLinearTool = mock<LinearTool>();
    mockTelegramTool = mock<TelegramTool>();
    mockAgentRunner = mock<AgentRunner>();
    mockLLMClient = mock<LLMClient>();

    (NotionTool as jest.Mock).mockReturnValue(mockNotionTool);
    (LinearTool as jest.Mock).mockReturnValue(mockLinearTool);
    (TelegramTool as jest.Mock).mockReturnValue(mockTelegramTool);
    (AgentRunner as jest.Mock).mockReturnValue(mockAgentRunner);
    (LLMClient as jest.Mock).mockReturnValue(mockLLMClient);

    taskWriter = new TaskWriter();
  });

  it('should initialize with correct config', () => {
    const config = taskWriter.configuration;
    expect(config.role).toBe('task-writer');
    expect(config.systemPrompt).toContain('Ты — Таск-менеджер');
  });

  it('should process approved backlogs', async () => {
    const backlog: BoardPost = {
      id: 'backlog-1',
      title: 'Backlog Item 1',
      type: 'backlog',
      status: 'approved',
      author: 'prioritizer',
      content: 'Backlog content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      notionPageId: 'page-id-1',
    };

    mockNotionTool.listPosts.mockResolvedValue([backlog]);

    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: `
**Название**: Implement Feature X
**Описание**: Description of Feature X
**Acceptance Criteria**:
- [ ] Criteria 1
- [ ] Criteria 2
**Ссылки**: https://notion.so/page-id-1
**Приоритет**: high
**Лейблы**: [feature, ux]
      `,
    });

    mockLinearTool.createIssue.mockResolvedValue({
      id: 'issue-1',
      title: 'Implement Feature X',
      priority: 2,
      labels: ['feature', 'ux'],
      url: 'https://linear.app/issue-1',
    });

    const result = await taskWriter.run({ task: 'Create tasks' });

    expect(mockNotionTool.listPosts).toHaveBeenCalledWith({ type: 'backlog', status: 'approved' });
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: taskWriter,
        task: expect.stringContaining('Create a Linear task'),
      }),
    );
    expect(mockLinearTool.createIssue).toHaveBeenCalledWith({
      issue: {
        title: 'Implement Feature X',
        description: expect.stringContaining('Description of Feature X'),
        priority: 2,
        labelNames: ['feature', 'ux'],
      },
    });
    expect(mockNotionTool.addComment).toHaveBeenCalledWith({
      postId: 'backlog-1',
      comment: expect.objectContaining({
        content: expect.stringContaining('Tasks created in Linear'),
      }),
    });
    expect(mockTelegramTool.sendNotification).toHaveBeenCalled();
    expect(result.output).toContain('Processed 1 backlogs');
  });

  it('should skip already processed backlogs', async () => {
    const backlog: BoardPost = {
      id: 'backlog-2',
      title: 'Processed Backlog',
      type: 'backlog',
      status: 'approved',
      author: 'prioritizer',
      content: 'Content',
      reviewers: [],
      comments: [
        {
          id: 'c1',
          author: 'task-writer',
          content: 'Tasks created in Linear: https://linear.app/issue-2',
          type: 'approval',
          createdAt: new Date(),
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValue([backlog]);

    const result = await taskWriter.run({ task: 'Create tasks' });

    expect(mockAgentRunner.run).not.toHaveBeenCalled();
    expect(mockLinearTool.createIssue).not.toHaveBeenCalled();
    expect(result.output).toContain('Processed 0 backlogs');
  });

  it('should handle no approved backlogs', async () => {
    mockNotionTool.listPosts.mockResolvedValue([]);

    const result = await taskWriter.run({ task: 'Create tasks' });

    expect(result.output).toBe('No approved backlogs found.');
    expect(mockAgentRunner.run).not.toHaveBeenCalled();
  });
});
