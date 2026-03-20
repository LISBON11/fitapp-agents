import { ResearchPipeline } from '../research-pipeline.js';
import { MarketScout } from '../../agents/market-scout.js';
import { ProductAnalyst } from '../../agents/product-analyst.js';
import { UXAdvisor } from '../../agents/ux-advisor.js';
import { Prioritizer } from '../../agents/prioritizer.js';
import { TaskWriter } from '../../agents/task-writer.js';
import { NotionTool } from '../../src/tools/notion.js';
import { TelegramTool } from '../../src/tools/telegram.js';
import { mock, MockProxy } from 'jest-mock-extended';
import { BoardPost } from '../../src/types/board.js';

jest.mock('../../agents/market-scout.js');
jest.mock('../../agents/product-analyst.js');
jest.mock('../../agents/ux-advisor.js');
jest.mock('../../agents/prioritizer.js');
jest.mock('../../agents/task-writer.js');
jest.mock('../../src/tools/notion.js');
jest.mock('../../src/tools/telegram.js');
jest.mock('../../src/utils/logger.js', () => ({
  createLogger: jest.fn().mockReturnValue({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  }),
}));

describe('ResearchPipeline', () => {
  let pipeline: ResearchPipeline;
  let marketScout: MockProxy<MarketScout>;
  let productAnalyst: MockProxy<ProductAnalyst>;
  let uxAdvisor: MockProxy<UXAdvisor>;
  let prioritizer: MockProxy<Prioritizer>;
  let taskWriter: MockProxy<TaskWriter>;
  let notionTool: MockProxy<NotionTool>;
  let telegramTool: MockProxy<TelegramTool>;

  beforeEach(() => {
    marketScout = mock<MarketScout>();
    productAnalyst = mock<ProductAnalyst>();
    uxAdvisor = mock<UXAdvisor>();
    prioritizer = mock<Prioritizer>();
    taskWriter = mock<TaskWriter>();
    notionTool = mock<NotionTool>();
    telegramTool = mock<TelegramTool>();

    // Mock NotionTool constructor
    (NotionTool as jest.Mock).mockReturnValue(notionTool);
    (TelegramTool as jest.Mock).mockReturnValue(telegramTool);

    pipeline = new ResearchPipeline({
      marketScout,
      productAnalyst,
      uxAdvisor,
      prioritizer,
      taskWriter,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should run full pipeline successfully', async () => {
    // Mock successful runs
    marketScout.run.mockResolvedValue({ success: true, output: 'Done' });
    productAnalyst.run.mockResolvedValue({ success: true, output: 'Done' });
    uxAdvisor.run.mockResolvedValue({ success: true, output: 'Done' });
    prioritizer.run.mockResolvedValue({ success: true, output: 'Done' });
    taskWriter.run.mockResolvedValue({ success: true, output: 'Done' });

    // Mock approvals
    const mockPost = {
      id: '1',
      title: 'Test Post',
      type: 'research',
      status: 'approved',
      author: 'market-scout',
      content: 'Content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as BoardPost;
    notionTool.listPosts.mockResolvedValue([mockPost]);

    await pipeline.run();

    expect(marketScout.run).toHaveBeenCalled();
    expect(productAnalyst.run).toHaveBeenCalled();
    expect(uxAdvisor.run).toHaveBeenCalled();
    expect(prioritizer.run).toHaveBeenCalled();
    expect(taskWriter.run).toHaveBeenCalled();
    expect(telegramTool.sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        notification: expect.objectContaining({ type: 'info' }),
      })
    );
  });

  it('should handle errors and send notification', async () => {
    marketScout.run.mockRejectedValue(new Error('Scout failed'));

    await expect(pipeline.run()).rejects.toThrow('Scout failed');

    expect(telegramTool.sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        notification: expect.objectContaining({ type: 'error' }),
      })
    );
  });

  it('should wait for approval', async () => {
    jest.useFakeTimers();
    
    // Mock first call returns empty, second returns post
    const mockPost = {
      id: '1',
      title: 'Approved Post',
      type: 'research',
      status: 'approved',
      author: 'market-scout',
      content: 'Content',
      reviewers: [],
      comments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as BoardPost;
    
    notionTool.listPosts
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([mockPost]);

    const promise = pipeline.waitForApproval({ postType: 'research', timeoutMinutes: 10 });
    
    // Allow initial async operations to complete
    await Promise.resolve();
    
    // Fast-forward time
    jest.advanceTimersByTime(5 * 60 * 1000);
    
    // Allow subsequent async operations to complete
    await Promise.resolve();
    
    const result = await promise;
    expect(result).toBe(mockPost);
    expect(notionTool.listPosts).toHaveBeenCalledTimes(2);
    
    jest.useRealTimers();
  });
});
