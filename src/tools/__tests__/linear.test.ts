import { LinearClient } from '@linear/sdk';
import { LinearTool } from '../linear';
import { createLogger } from '../../utils/logger';

jest.mock('@linear/sdk');
jest.mock('../../utils/logger');

const mockedLinearClient = LinearClient as jest.MockedClass<typeof LinearClient>;
const mockedCreateLogger = createLogger as jest.Mock;

describe('LinearTool', () => {
  let tool: LinearTool;
  const mockLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };

  const mockClientInstance = {
    createIssue: jest.fn(),
    createIssueLabel: jest.fn(),
    issueLabels: jest.fn(),
    issues: jest.fn(),
  };

  beforeEach(() => {
    process.env.LINEAR_API_KEY = 'test-key';
    process.env.LINEAR_TEAM_ID = 'test-team-id';
    mockedCreateLogger.mockReturnValue(mockLogger);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockedLinearClient.mockImplementation(() => mockClientInstance as any);

    tool = new LinearTool();
    jest.clearAllMocks();
  });

  afterEach(() => {
    delete process.env.LINEAR_API_KEY;
    delete process.env.LINEAR_TEAM_ID;
  });

  describe('createIssue', () => {
    it('should create an issue successfully', async () => {
      const mockIssue = {
        id: 'issue-1',
        title: 'Test Issue',
        description: 'Test Description',
        priority: 1,
        url: 'http://linear.app/issue-1',
      };

      mockClientInstance.createIssue.mockResolvedValue({
        issue: Promise.resolve(mockIssue),
      });

      const result = await tool.createIssue({
        issue: {
          title: 'Test Issue',
          description: 'Test Description',
          priority: 1,
        },
      });

      expect(mockClientInstance.createIssue).toHaveBeenCalledWith({
        teamId: 'test-team-id',
        title: 'Test Issue',
        description: 'Test Description',
        priority: 1,
        labelIds: undefined,
        parentId: undefined,
      });

      expect(result).toEqual({
        id: 'issue-1',
        title: 'Test Issue',
        description: 'Test Description',
        priority: 1,
        labels: [],
        url: 'http://linear.app/issue-1',
      });
    });

    it('should create issue with labels', async () => {
      const mockLabel = { id: 'label-1', name: 'bug', color: 'red' };
      const mockIssue = {
        id: 'issue-1',
        title: 'Bug',
        priority: 0,
        url: 'url',
      };

      // Mock getOrCreateLabel behavior
      // First call to issueLabels returns empty, so it creates new label
      mockClientInstance.issueLabels.mockResolvedValue({ nodes: [] });
      mockClientInstance.createIssueLabel.mockResolvedValue({
        issueLabel: Promise.resolve(mockLabel),
      });

      mockClientInstance.createIssue.mockResolvedValue({
        issue: Promise.resolve(mockIssue),
      });

      await tool.createIssue({
        issue: {
          title: 'Bug',
          labelNames: ['bug'],
        },
      });

      expect(mockClientInstance.createIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          labelIds: ['label-1'],
        }),
      );
    });
  });

  describe('getOrCreateLabel', () => {
    it('should return existing label', async () => {
      const mockLabel = { id: 'label-1', name: 'existing', color: 'blue' };
      mockClientInstance.issueLabels.mockResolvedValue({
        nodes: [mockLabel],
      });

      const result = await tool.getOrCreateLabel({ name: 'existing' });

      expect(result).toEqual(mockLabel);
      expect(mockClientInstance.createIssueLabel).not.toHaveBeenCalled();
    });

    it('should create new label if not found', async () => {
      mockClientInstance.issueLabels.mockResolvedValue({ nodes: [] });
      const mockLabel = { id: 'label-2', name: 'new', color: 'green' };
      mockClientInstance.createIssueLabel.mockResolvedValue({
        issueLabel: Promise.resolve(mockLabel),
      });

      const result = await tool.getOrCreateLabel({ name: 'new', color: 'green' });

      expect(result).toEqual(mockLabel);
      expect(mockClientInstance.createIssueLabel).toHaveBeenCalledWith({
        teamId: 'test-team-id',
        name: 'new',
        color: 'green',
      });
    });
  });

  describe('listIssues', () => {
    it('should list issues with filter', async () => {
      const mockIssue = {
        id: 'issue-1',
        title: 'Task',
        description: 'Desc',
        priority: 2,
        url: 'url',
        labels: jest.fn().mockResolvedValue({ nodes: [{ name: 'feature' }] }),
      };

      mockClientInstance.issues.mockResolvedValue({
        nodes: [mockIssue],
      });

      const result = await tool.listIssues({ labelName: 'feature', limit: 5 });

      expect(mockClientInstance.issues).toHaveBeenCalledWith({
        filter: {
          team: { id: { eq: 'test-team-id' } },
          labels: { some: { name: { eq: 'feature' } } },
        },
        first: 5,
      });

      expect(result).toHaveLength(1);
      expect(result[0].labels).toEqual(['feature']);
    });
  });
});
