import { MarketScout } from '../market-scout.js';
import { AppStoreTool } from '../../src/tools/app-store.js';
import { WebSearchTool } from '../../src/tools/web-search.js';
import { AgentRunner } from '../../src/utils/agent-runner.js';
import { LLMClient } from '../../src/utils/llm-client.js';
import { mock } from 'jest-mock-extended';

jest.mock('../../src/tools/app-store.js');
jest.mock('../../src/tools/web-search.js');
jest.mock('../../src/utils/agent-runner.js');
jest.mock('../../src/tools/notion.js'); // Mock NotionTool used in BaseAgent
jest.mock('../../src/utils/llm-client.js'); // Mock LLMClient used in BaseAgent

describe('MarketScout', () => {
  let marketScout: MarketScout;
  let mockAppStoreTool: jest.Mocked<AppStoreTool>;
  let mockWebSearchTool: jest.Mocked<WebSearchTool>;
  let mockAgentRunner: jest.Mocked<AgentRunner>;
  let mockLLMClient: jest.Mocked<LLMClient>;

  beforeEach(() => {
    mockAppStoreTool = mock<AppStoreTool>();
    mockWebSearchTool = mock<WebSearchTool>();
    mockAgentRunner = mock<AgentRunner>();
    mockLLMClient = mock<LLMClient>();

    (AppStoreTool as jest.Mock).mockReturnValue(mockAppStoreTool);
    (WebSearchTool as jest.Mock).mockReturnValue(mockWebSearchTool);
    (AgentRunner as jest.Mock).mockReturnValue(mockAgentRunner);
    (LLMClient as jest.Mock).mockReturnValue(mockLLMClient);

    marketScout = new MarketScout();
  });

  it('should initialize with correct config', () => {
    const config = marketScout.configuration;
    expect(config.role).toBe('market-scout');
    expect(config.systemPrompt).toContain('Ты — Разведчик');
    expect(config.tools).toHaveLength(4);
  });

  it('should run agent runner with correct parameters', async () => {
    const task = 'Analyze competitors';
    const context = 'Some context';
    const expectedResult = { success: true, output: 'Analysis complete' };

    mockAgentRunner.run.mockResolvedValue(expectedResult);

    const result = await marketScout.run({ task, context });

    expect(mockAgentRunner.run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: marketScout,
        task,
        context,
        toolExecutors: expect.any(Object),
      }),
    );
    expect(result).toEqual(expectedResult);
  });

  it('should execute search_app_store tool correctly', async () => {
    const task = 'Analyze competitors';
    mockAgentRunner.run.mockImplementation(async ({ toolExecutors }) => {
      if (toolExecutors && toolExecutors.search_app_store) {
        await toolExecutors.search_app_store({ query: 'gym', country: 'us' });
      }
      return { success: true, output: 'done' };
    });

    await marketScout.run({ task });

    expect(mockAppStoreTool.searchApps).toHaveBeenCalledWith({ query: 'gym', country: 'us' });
  });

  it('should execute get_app_reviews tool correctly', async () => {
    const task = 'Analyze competitors';
    mockAgentRunner.run.mockImplementation(async ({ toolExecutors }) => {
      if (toolExecutors && toolExecutors.get_app_reviews) {
        await toolExecutors.get_app_reviews({ appId: '123', country: 'us' });
      }
      return { success: true, output: 'done' };
    });

    await marketScout.run({ task });

    expect(mockAppStoreTool.getTopPositiveReviews).toHaveBeenCalledWith({
      appId: '123',
      country: 'us',
      limit: 5,
    });
    expect(mockAppStoreTool.getTopNegativeReviews).toHaveBeenCalledWith({
      appId: '123',
      country: 'us',
      limit: 5,
    });
  });

  it('should execute search_web tool correctly', async () => {
    const task = 'Analyze competitors';
    mockAgentRunner.run.mockImplementation(async ({ toolExecutors }) => {
      if (toolExecutors && toolExecutors.search_web) {
        await toolExecutors.search_web({ query: 'gym app reviews' });
      }
      return { success: true, output: 'done' };
    });

    await marketScout.run({ task });

    expect(mockWebSearchTool.search).toHaveBeenCalledWith({ query: 'gym app reviews' });
  });

  it('should execute search_reddit tool correctly', async () => {
    const task = 'Analyze competitors';
    mockAgentRunner.run.mockImplementation(async ({ toolExecutors }) => {
      if (toolExecutors && toolExecutors.search_reddit) {
        await toolExecutors.search_reddit({ query: 'gym app reddit' });
      }
      return { success: true, output: 'done' };
    });

    await marketScout.run({ task });

    expect(mockWebSearchTool.searchReddit).toHaveBeenCalledWith({ query: 'gym app reddit' });
  });
});
