import { UXAdvisor } from '../ux-advisor.js';
import { NotionTool } from '../../src/tools/notion.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');

describe('UXAdvisor', () => {
  let uxAdvisor: UXAdvisor;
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

    uxAdvisor = new UXAdvisor();
  });

  it('should initialize with correct config', () => {
    const config = uxAdvisor.configuration;
    expect(config.role).toBe('ux-advisor');
    expect(config.systemPrompt).toContain('Ты — UX Советник');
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

    mockNotionTool.listPosts.mockResolvedValueOnce([featureList]); // First call for feature lists
    mockNotionTool.listPosts.mockResolvedValueOnce([]); // Second call for existing briefs

    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'UX Brief content',
    });

    const result = await uxAdvisor.run({ task: 'Create UX briefs' });

    expect(mockNotionTool.listPosts).toHaveBeenCalledWith({
      type: 'feature-list',
      status: 'approved',
    });
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: uxAdvisor,
        task: expect.stringContaining('Create UX briefs'),
      }),
    );
    expect(mockNotionTool.createPost).toHaveBeenCalledWith({
      post: expect.objectContaining({
        type: 'ux-brief',
        title: expect.stringContaining('UX Brief: Feature List 1'),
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

    const existingBrief: BoardPost = {
      id: 'brief-1',
      title: 'UX Brief: Existing List',
      type: 'ux-brief',
      status: 'published',
      author: 'ux-advisor',
      content: 'Based on feature list: Existing List\n\nBrief...',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValueOnce([featureList]);
    mockNotionTool.listPosts.mockResolvedValueOnce([existingBrief]);

    const result = await uxAdvisor.run({ task: 'Create UX briefs' });

    expect(mockAgentRunner.run).not.toHaveBeenCalled();
    expect(mockNotionTool.createPost).not.toHaveBeenCalled();
    expect(result.output).toContain('Processed 0 feature lists');
  });

  it('should handle no approved feature lists', async () => {
    mockNotionTool.listPosts.mockResolvedValueOnce([]);

    const result = await uxAdvisor.run({ task: 'Create UX briefs' });

    expect(result.output).toBe('No approved feature lists found.');
    expect(mockAgentRunner.run).not.toHaveBeenCalled();
  });
});
