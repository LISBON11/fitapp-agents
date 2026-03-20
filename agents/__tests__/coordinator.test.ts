import { Coordinator } from '../coordinator.js';
import { NotionTool } from '../../src/tools/notion.js';
import { TelegramTool } from '../../src/tools/telegram.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';
import fs from 'fs/promises';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/tools/telegram.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');
jest.mock('fs/promises');

describe('Coordinator', () => {
  let coordinator: Coordinator;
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
    (fs.readFile as jest.Mock).mockResolvedValue(
      JSON.stringify({
        role: 'coordinator',
        lastRunAt: null,
        tasksCompleted: 0,
        currentTaskId: null,
        pendingTasks: [],
      }),
    );
    (fs.writeFile as jest.Mock).mockResolvedValue(undefined);
    (fs.mkdir as jest.Mock).mockResolvedValue(undefined);

    coordinator = new Coordinator();
  });

  it('should initialize with correct config', () => {
    const config = coordinator.configuration;
    expect(config.role).toBe('coordinator');
    expect(config.systemPrompt).toContain('Ты — Координатор');
  });

  it('should generate tasks based on board state', async () => {
    const posts: BoardPost[] = [
      {
        id: 'post-1',
        title: 'Competitor Analysis',
        type: 'research',
        status: 'approved',
        author: 'market-scout',
        content: 'Analysis content',
        reviewers: [],
        comments: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    mockNotionTool.listPosts.mockResolvedValue(posts);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: `
АГЕНТ: product-analyst
ЗАДАЧА: Analyze research and propose features
ПРИОРИТЕТ: high
      `,
    });

    const result = await coordinator.run({ task: 'Coordinate tasks' });

    expect(mockNotionTool.listPosts).toHaveBeenCalled();
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: coordinator,
        task: expect.stringContaining('Analyze the board state'),
      }),
    );
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('coordinator.json'),
      expect.stringContaining('Analyze research and propose features'),
      'utf-8',
    );
    expect(result.output).toContain('Generated 1 tasks');
  });

  it('should handle empty board state', async () => {
    mockNotionTool.listPosts.mockResolvedValue([]);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: `
АГЕНТ: market-scout
ЗАДАЧА: Research competitors
ПРИОРИТЕТ: medium
      `,
    });

    await coordinator.run({ task: 'Coordinate tasks' });

    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('coordinator.json'),
      expect.stringContaining('Research competitors'),
      'utf-8',
    );
  });

  it('should handle parsing multiple tasks', async () => {
    mockNotionTool.listPosts.mockResolvedValue([]);
    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: `
АГЕНТ: market-scout
ЗАДАЧА: Task 1
ПРИОРИТЕТ: high

АГЕНТ: product-analyst
ЗАДАЧА: Task 2
ПРИОРИТЕТ: low
      `,
    });

    const result = await coordinator.run({ task: 'Coordinate tasks' });

    expect(result.output).toContain('Generated 2 tasks');
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('coordinator.json'),
      expect.stringContaining('Task 1'),
      'utf-8',
    );
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('coordinator.json'),
      expect.stringContaining('Task 2'),
      'utf-8',
    );
  });
});
