import { ProductAnalyst } from '../product-analyst.js';
import { NotionTool } from '../../src/tools/notion.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../src/tools/notion.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/utils/llm-client.js');

describe('ProductAnalyst', () => {
  let productAnalyst: ProductAnalyst;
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

    productAnalyst = new ProductAnalyst();
  });

  it('should initialize with correct config', () => {
    const config = productAnalyst.configuration;
    expect(config.role).toBe('product-analyst');
    expect(config.systemPrompt).toContain('Ты — Продуктовый аналитик');
  });

  it('should process approved research posts', async () => {
    const researchPost: BoardPost = {
      id: 'research-1',
      title: 'Competitor Analysis',
      type: 'research',
      status: 'approved',
      author: 'market-scout',
      content: 'Research content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValueOnce([researchPost]); // First call for research
    mockNotionTool.listPosts.mockResolvedValueOnce([]); // Second call for existing feature lists

    mockAgentRunner.run.mockResolvedValue({
      success: true,
      output: 'Feature list content',
    });

    const result = await productAnalyst.run({ task: 'Analyze research' });

    expect(mockNotionTool.listPosts).toHaveBeenCalledWith({ type: 'research', status: 'approved' });
    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: productAnalyst,
        task: expect.stringContaining('Analyze this research'),
      }),
    );
    expect(mockNotionTool.createPost).toHaveBeenCalledWith({
      post: expect.objectContaining({
        type: 'feature-list',
        title: expect.stringContaining('Features based on: Competitor Analysis'),
        content: expect.stringContaining('Based on research: Competitor Analysis'),
        reviewers: ['ux-advisor', 'prioritizer', 'critic'],
      }),
    });
    expect(result.output).toContain('Processed 1 research posts');
  });

  it('should skip already processed research', async () => {
    const researchPost: BoardPost = {
      id: 'research-2',
      title: 'Existing Research',
      type: 'research',
      status: 'approved',
      author: 'market-scout',
      content: 'Research content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const existingFeatureList: BoardPost = {
      id: 'feature-list-1',
      title: 'Features based on: Existing Research',
      type: 'feature-list',
      status: 'published',
      author: 'product-analyst',
      content: 'Based on research: Existing Research\n\nFeatures...',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockNotionTool.listPosts.mockResolvedValueOnce([researchPost]);
    mockNotionTool.listPosts.mockResolvedValueOnce([existingFeatureList]);

    const result = await productAnalyst.run({ task: 'Analyze research' });

    expect(mockAgentRunner.run).not.toHaveBeenCalled();
    expect(mockNotionTool.createPost).not.toHaveBeenCalled();
    expect(result.output).toContain('Processed 0 research posts');
  });

  it('should handle no approved research', async () => {
    mockNotionTool.listPosts.mockResolvedValueOnce([]);

    const result = await productAnalyst.run({ task: 'Analyze research' });

    expect(result.output).toBe('No approved research found.');
    expect(mockAgentRunner.run).not.toHaveBeenCalled();
  });
});
