import axios from 'axios';
import { WebSearchTool } from '../web-search';
import * as cache from '../../utils/cache';

jest.mock('axios');
jest.mock('../../utils/cache');

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedCache = cache as jest.Mocked<typeof cache>;

describe('WebSearchTool', () => {
  let tool: WebSearchTool;

  beforeEach(() => {
    tool = new WebSearchTool();
    jest.clearAllMocks();
  });

  describe('search', () => {
    it('should return cached results if available', async () => {
      const cachedResults = [{ title: 'Test', url: 'http://test.com', snippet: 'Test snippet' }];
      mockedCache.get.mockResolvedValue(cachedResults);

      const results = await tool.search({ query: 'test' });

      expect(results).toEqual(cachedResults);
      expect(mockedCache.get).toHaveBeenCalledWith({ key: 'web-search-test' });
      expect(mockedAxios.get).not.toHaveBeenCalled();
    });

    it('should perform search via DuckDuckGo API if not cached', async () => {
      mockedCache.get.mockResolvedValue(null);
      mockedAxios.get.mockResolvedValue({
        data: {
          AbstractURL: 'http://abstract.com',
          AbstractText: 'Abstract text',
          AbstractSource: 'Abstract source',
          Heading: 'Abstract Heading',
          RelatedTopics: [
            {
              FirstURL: 'http://related.com',
              Text: 'Related text',
              Result: '<a href="http://related.com">Related Title</a>',
            },
          ],
        },
      });

      const results = await tool.search({ query: 'test' });

      expect(results).toHaveLength(2);
      expect(results[0]).toEqual({
        title: 'Abstract Heading',
        url: 'http://abstract.com',
        snippet: 'Abstract text',
      });
      expect(results[1]).toEqual({
        title: 'Related Title',
        url: 'http://related.com',
        snippet: 'Related text',
      });

      expect(mockedCache.set).toHaveBeenCalledWith({
        key: 'web-search-test',
        value: results,
        ttlHours: 6,
      });
    });

    it('should handle empty results', async () => {
      mockedCache.get.mockResolvedValue(null);
      mockedAxios.get.mockResolvedValue({
        data: {
          RelatedTopics: [],
        },
      });

      const results = await tool.search({ query: 'empty' });

      expect(results).toEqual([]);
    });
  });

  describe('fetchPage', () => {
    it('should return cached content if available', async () => {
      const cachedContent = {
        url: 'http://test.com',
        title: 'Test Page',
        text: 'Test content',
        links: [],
      };
      mockedCache.get.mockResolvedValue(cachedContent);

      const content = await tool.fetchPage({ url: 'http://test.com' });

      expect(content).toEqual(cachedContent);
      expect(mockedAxios.get).not.toHaveBeenCalled();
    });

    it('should fetch and parse page content', async () => {
      mockedCache.get.mockResolvedValue(null);
      const html = `
        <html>
          <head><title>Test Page</title></head>
          <body>
            <nav>Menu</nav>
            <h1>Header</h1>
            <p>Main content.</p>
            <a href="http://link.com">Link</a>
            <footer>Footer</footer>
          </body>
        </html>
      `;
      mockedAxios.get.mockResolvedValue({ data: html });

      const content = await tool.fetchPage({ url: 'http://test.com' });

      expect(content.title).toBe('Test Page');
      expect(content.text).toContain('Header');
      expect(content.text).toContain('Main content.');
      expect(content.text).not.toContain('Menu');
      expect(content.text).not.toContain('Footer');
      expect(content.links).toContain('http://link.com');

      expect(mockedCache.set).toHaveBeenCalledWith({
        key: 'web-page-http://test.com',
        value: content,
        ttlHours: 24,
      });
    });
  });

  describe('searchReddit', () => {
    it('should construct query with site:reddit.com and subreddits', async () => {
      // Mock search implementation to verify arguments
      const searchSpy = jest.spyOn(tool, 'search').mockResolvedValue([]);

      await tool.searchReddit({ query: 'protein' });

      expect(searchSpy).toHaveBeenCalledWith({
        query: 'protein site:reddit.com (r/fitness OR r/GYM OR r/bodybuilding OR r/loseit)',
        limit: undefined,
      });
    });

    it('should use custom subreddits', async () => {
      const searchSpy = jest.spyOn(tool, 'search').mockResolvedValue([]);

      await tool.searchReddit({
        query: 'yoga',
        subreddits: ['yoga', 'flexibility'],
      });

      expect(searchSpy).toHaveBeenCalledWith({
        query: 'yoga site:reddit.com (r/yoga OR r/flexibility)',
        limit: undefined,
      });
    });
  });
});
