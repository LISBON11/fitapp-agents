import { Prioritizer } from '../prioritizer.js';
import { NotionTool } from '../../src/tools/notion.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');

describe('Prioritizer', () => {
  let prioritizer: Prioritizer;
  let mockNotionTool: jest.Mocked<NotionTool>;
  let mockAgentRunner: jest.Mocked<AgentRunner>;
  let mockLLMClient: jest.Mocked<LLMClient>;

  beforeEach(() => {
    mockNotionTool = mock<NotionTool>();
    mockAgentRunner = mock<AgentRunner>();
    mockLLMClient = mock<LLMClient>();

    (NotionTool as jest.Mock).mockReturnValue(mockNotionTool);
    (AgentRunner as jest.Mock).mockReturnValue(mockAgentRunner);
    (LLMClient as jest.Mock).mockReturnValue(mockLLMClient);

    prioritizer = new Prioritizer();
  });

  it('should initialize with correct config', () => {
    const config = prioritizer.configuration;
    expect(config.role).toBe('prioritizer');
    expect(config.systemPrompt).toContain('Ты — Приоритизатор');
  });

  it('should process approved feature lists', async () => {
    const featureList: BoardPost = {
      id: 'list-1',
      title: 'Feature List 1',
      type: 'feature-list',
      status: 'approved',
      author: 'product-analyst',
      content: 'Feature list content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const uxBrief: BoardPost = {
      id: 'brief-1',
      title: 'UX Brief: Feature List 1',
      type: 'ux-brief',
      status: 'approved',
      author: 'ux-advisor',
      content: 'UX Brief content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValueOnce([featureList]); // First call for feature lists
    mockNotionTool.listPosts.mockResolvedValueOnce([uxBrief]); // Second call for ux briefs
    mockNotionTool.listPosts.mockResolvedValueOnce([]); // Third call for existing backlogs

    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'Backlog content',
    });

    const result = await prioritizer.run({ task: 'Prioritize backlog' });

    expect(mockNotionTool.listPosts).toHaveBeenCalledWith({
      type: 'feature-list',
      status: 'approved',
    });
    expect(mockNotionTool.listPosts).toHaveBeenCalledWith({ type: 'ux-brief', status: 'approved' });
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: prioritizer,
        task: expect.stringContaining('Prioritize features from this list'),
      }),
    );
    expect(mockNotionTool.createPost).toHaveBeenCalledWith({
      post: expect.objectContaining({
        type: 'backlog',
        title: expect.stringContaining('Backlog: Feature List 1'),
        content: expect.stringContaining('Based on feature list: Feature List 1'),
        reviewers: ['critic'],
      }),
    });
    expect(result.output).toContain('Processed 1 feature lists');
  });

  it('should skip already processed feature lists', async () => {
    const featureList: BoardPost = {
      id: 'list-2',
      title: 'Existing List',
      type: 'feature-list',
      status: 'approved',
      author: 'product-analyst',
      content: 'Content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const existingBacklog: BoardPost = {
      id: 'backlog-1',
      title: 'Backlog: Existing List',
      type: 'backlog',
      status: 'published',
      author: 'prioritizer',
      content: 'Based on feature list: Existing List\n\nBacklog...',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValueOnce([featureList]);
    mockNotionTool.listPosts.mockResolvedValueOnce([]);
    mockNotionTool.listPosts.mockResolvedValueOnce([existingBacklog]);

    const result = await prioritizer.run({ task: 'Prioritize backlog' });

    expect(mockAgentRunner.run).not.toHaveBeenCalled();
    expect(mockNotionTool.createPost).not.toHaveBeenCalled();
    expect(result.output).toContain('Processed 0 feature lists');
  });

  it('should handle no approved feature lists', async () => {
    mockNotionTool.listPosts.mockResolvedValueOnce([]);
    mockNotionTool.listPosts.mockResolvedValueOnce([]);

    const result = await prioritizer.run({ task: 'Prioritize backlog' });

    expect(result.output).toBe('No approved feature lists found.');
    expect(mockAgentRunner.run).not.toHaveBeenCalled();
  });
});
