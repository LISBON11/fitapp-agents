import { NotionTool } from '../notion.js';
import { Client } from '@notionhq/client';
import { PostStatus, PostType } from '../../types/board.js';
import { AgentRole } from '../../types/agents.js';

jest.mock('@notionhq/client');

describe('NotionTool', () => {
  let tool: NotionTool;
  let pagesMock: Record<string, jest.Mock>;
  let commentsMock: Record<string, jest.Mock>;
  let blocksMock: Record<string, Record<string, jest.Mock>>;
  let databasesMock: Record<string, jest.Mock>;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Create mocks for sub-properties
    pagesMock = {
      create: jest.fn(),
      update: jest.fn(),
      retrieve: jest.fn(),
    };
    commentsMock = {
      create: jest.fn(),
      list: jest.fn(),
    };
    blocksMock = {
      children: {
        list: jest.fn(),
      },
    };
    databasesMock = {
      query: jest.fn(),
    };

    // Assign sub-mocks
    // We use Object.defineProperty or just assignment if types allow
    // Since we are mocking the class instance, we can just return an object with these properties
    (Client as unknown as jest.Mock).mockImplementation(() => ({
      pages: pagesMock,
      comments: commentsMock,
      blocks: blocksMock,
      databases: databasesMock,
    }));

    process.env.NOTION_API_KEY = 'test-api-key';
    process.env.NOTION_DATABASE_ID = 'test-db-id';

    tool = new NotionTool();
  });

  afterEach(() => {
    delete process.env.NOTION_API_KEY;
    delete process.env.NOTION_DATABASE_ID;
  });

  describe('createPost', () => {
    it('should create a post in Notion', async () => {
      const postData = {
        title: 'Test Post',
        type: 'feature-list' as PostType,
        author: 'coordinator' as AgentRole,
        status: 'published' as PostStatus,
        reviewers: ['product-analyst'] as AgentRole[],
        content: 'Test content',
      };

      const mockResponse = {
        id: 'new-page-id',
        created_time: '2023-01-01T00:00:00.000Z',
        last_edited_time: '2023-01-01T00:00:00.000Z',
      };

      pagesMock.create.mockResolvedValue(mockResponse);

      const result = await tool.createPost({ post: postData });

      expect(pagesMock.create).toHaveBeenCalledWith(
        expect.objectContaining({
          parent: { database_id: 'test-db-id' },
          properties: expect.objectContaining({
            Name: { title: [{ text: { content: 'Test Post' } }] },
            Type: { select: { name: 'feature-list' } },
          }),
        }),
      );

      expect(result).toEqual(
        expect.objectContaining({
          id: 'new-page-id',
          title: 'Test Post',
          notionPageId: 'new-page-id',
        }),
      );
    });
  });

  describe('updatePostStatus', () => {
    it('should update post status', async () => {
      pagesMock.update.mockResolvedValue({});

      await tool.updatePostStatus({ postId: 'page-id', status: 'approved' });

      expect(pagesMock.update).toHaveBeenCalledWith({
        page_id: 'page-id',
        properties: {
          Status: { status: { name: 'approved' } },
        },
      });
    });
  });

  describe('addComment', () => {
    it('should add a comment to a post', async () => {
      const commentData = {
        author: 'critic' as AgentRole,
        type: 'review' as const,
        content: 'Good job',
      };

      const mockResponse = {
        id: 'comment-id',
        created_time: '2023-01-01T00:00:00.000Z',
      };

      commentsMock.create.mockResolvedValue(mockResponse);

      const result = await tool.addComment({ postId: 'page-id', comment: commentData });

      expect(commentsMock.create).toHaveBeenCalledWith(
        expect.objectContaining({
          parent: { page_id: 'page-id' },
          rich_text: [{ text: { content: '[review] critic: Good job' } }],
        }),
      );

      expect(result).toEqual(
        expect.objectContaining({
          id: 'comment-id',
          content: 'Good job',
        }),
      );
    });
  });

  describe('getPost', () => {
    it('should fetch a post with content and comments', async () => {
      const mockPage = {
        id: 'page-id',
        created_time: '2023-01-01T00:00:00.000Z',
        last_edited_time: '2023-01-01T00:00:00.000Z',
        properties: {
          Name: { title: [{ plain_text: 'Test Post' }] },
          Type: { select: { name: 'task' } },
          Author: { select: { name: 'coordinator' } },
          Status: { status: { name: 'in-review' } },
          Reviewers: { multi_select: [] },
        },
      };

      const mockBlocks = {
        results: [
          {
            type: 'paragraph',
            paragraph: { rich_text: [{ plain_text: 'Post content' }] },
          },
        ],
      };

      const mockComments = {
        results: [
          {
            id: 'c1',
            created_time: '2023-01-01T00:00:00.000Z',
            rich_text: [{ plain_text: '[question] critic: Why?' }],
          },
        ],
      };

      pagesMock.retrieve.mockResolvedValue(mockPage);
      blocksMock.children.list.mockResolvedValue(mockBlocks);
      commentsMock.list.mockResolvedValue(mockComments);

      const result = await tool.getPost({ postId: 'page-id' });

      expect(result).not.toBeNull();
      expect(result?.title).toBe('Test Post');
      expect(result?.content).toBe('Post content');
      expect(result?.comments).toHaveLength(1);
      expect(result?.comments[0].content).toBe('Why?');
      expect(result?.comments[0].author).toBe('critic');
    });

    it('should return null if page properties are missing', async () => {
      pagesMock.retrieve.mockResolvedValue({ id: 'page-id' }); // No properties

      const result = await tool.getPost({ postId: 'page-id' });

      expect(result).toBeNull();
    });
  });

  describe('listPosts', () => {
    it('should list posts with filters', async () => {
      const mockQueryResponse = {
        results: [{ id: 'p1' }, { id: 'p2' }],
      };

      databasesMock.query.mockResolvedValue(mockQueryResponse);

      // Mock getPost to return a dummy post
      jest.spyOn(tool, 'getPost').mockResolvedValue({
        id: 'p1',
        title: 'Post 1',
      } as unknown as import('../../types/board.js').BoardPost);

      const result = await tool.listPosts({ status: 'published', limit: 5 });

      expect(databasesMock.query).toHaveBeenCalledWith(
        expect.objectContaining({
          database_id: 'test-db-id',
          page_size: 5,
          filter: {
            and: [{ property: 'Status', status: { equals: 'published' } }],
          },
        }),
      );

      expect(result).toHaveLength(2);
    });
  });

  describe('getPendingReviews', () => {
    it('should get pending reviews for an agent', async () => {
      const mockQueryResponse = {
        results: [{ id: 'p1' }],
      };

      databasesMock.query.mockResolvedValue(mockQueryResponse);
      jest
        .spyOn(tool, 'getPost')
        .mockResolvedValue({ id: 'p1' } as unknown as import('../../types/board.js').BoardPost);

      await tool.getPendingReviews({ reviewerRole: 'ux-advisor' });

      expect(databasesMock.query).toHaveBeenCalledWith(
        expect.objectContaining({
          filter: {
            and: [
              { property: 'Status', status: { equals: 'in-review' } },
              { property: 'Reviewers', multi_select: { contains: 'ux-advisor' } },
            ],
          },
        }),
      );
    });
  });
});
