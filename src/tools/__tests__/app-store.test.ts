import { AppStoreTool, AppInfo } from '../app-store.js';
import * as store from 'app-store-scraper';
import * as cache from '../../utils/cache.js';

jest.mock('app-store-scraper', () => ({
  search: jest.fn(),
  app: jest.fn(),
  reviews: jest.fn(),
  sort: {
    RECENT: 'recent',
    HELPFUL: 'helpful',
  },
}));

jest.mock('../../utils/cache.js');

describe('AppStoreTool', () => {
  let tool: AppStoreTool;
  const mockStore = store as jest.Mocked<typeof store>;
  const mockCache = cache as jest.Mocked<typeof cache>;

  beforeEach(() => {
    jest.clearAllMocks();
    tool = new AppStoreTool();
  });

  describe('searchApps', () => {
    it('should search apps and cache results', async () => {
      const mockApps = [
        {
          id: 123,
          title: 'Test App',
          description: 'Desc',
          score: 4.5,
          reviews: 100,
          version: '1.0',
          released: '2023-01-01',
          developer: 'Dev',
          price: 0,
          genres: ['Health'],
        },
      ];

      mockCache.get.mockResolvedValue(null);
      (mockStore.search as jest.Mock).mockResolvedValue(mockApps);

      const result = await tool.searchApps({ query: 'fitness' });

      expect(mockCache.get).toHaveBeenCalledWith({ key: 'app-store-search-fitness-us' });
      expect(mockStore.search).toHaveBeenCalledWith({
        term: 'fitness',
        num: 10,
        country: 'us',
      });
      expect(mockCache.set).toHaveBeenCalledWith({
        key: 'app-store-search-fitness-us',
        value: {
          apps: [
            expect.objectContaining({
              id: 123,
              name: 'Test App',
            }),
          ],
        },
      });
      expect(result.apps).toHaveLength(1);
      expect(result.apps[0].name).toBe('Test App');
    });

    it('should return cached results if available', async () => {
      const cachedResult = { apps: [{ id: 123, name: 'Cached App' } as unknown as AppInfo] };
      mockCache.get.mockResolvedValue(cachedResult);

      const result = await tool.searchApps({ query: 'fitness' });

      expect(mockStore.search).not.toHaveBeenCalled();
      expect(result).toEqual(cachedResult);
    });
  });

  describe('getAppInfo', () => {
    it('should get app info and cache it', async () => {
      const mockApp = {
        id: 123,
        title: 'Test App',
        description: 'Desc',
        score: 4.5,
        reviews: 100,
        version: '1.0',
        released: '2023-01-01',
        developer: 'Dev',
        price: 0,
        genres: ['Health'],
      };

      mockCache.get.mockResolvedValue(null);
      (mockStore.app as jest.Mock).mockResolvedValue(mockApp);

      const result = await tool.getAppInfo({ appId: '123' });

      expect(mockCache.get).toHaveBeenCalledWith({ key: 'app-store-info-123-us' });
      expect(mockStore.app).toHaveBeenCalledWith({
        id: '123',
        country: 'us',
      });
      expect(mockCache.set).toHaveBeenCalled();
      expect(result.name).toBe('Test App');
    });
  });

  describe('getReviews', () => {
    it('should get reviews and cache them', async () => {
      const mockReviews = [
        {
          id: 'r1',
          userName: 'User',
          score: 5,
          title: 'Great',
          text: 'Love it',
          updated: '2023-01-01',
        },
      ];

      mockCache.get.mockResolvedValue(null);
      (mockStore.reviews as jest.Mock).mockResolvedValue(mockReviews);

      const result = await tool.getReviews({ appId: '123' });

      expect(mockCache.get).toHaveBeenCalledWith({ key: 'app-store-reviews-123-us-1-recent' });
      expect(mockStore.reviews).toHaveBeenCalledWith({
        id: '123',
        country: 'us',
        page: 1,
        sort: 'recent',
      });
      expect(mockCache.set).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Great');
    });
  });

  describe('getTopNegativeReviews', () => {
    it('should filter negative reviews', async () => {
      const mockReviews = [
        { id: 'r1', score: 1, title: 'Bad', text: 'Hate it' },
        { id: 'r2', score: 5, title: 'Good', text: 'Love it' },
        { id: 'r3', score: 2, title: 'Meh', text: 'Okay' },
      ];

      // Mock store.reviews to return results only for the first page
      (mockStore.reviews as jest.Mock).mockImplementation((params) => {
        if (params.page === 1) {
          return Promise.resolve(mockReviews);
        }
        return Promise.resolve([]);
      });
      mockCache.get.mockResolvedValue(null); // Ensure no cache hit for getReviews

      const result = await tool.getTopNegativeReviews({ appId: '123', limit: 10 });

      expect(result).toHaveLength(2);
      expect(result.map((r) => r.rating)).toEqual([1, 2]);
    });
  });

  describe('getTopPositiveReviews', () => {
    it('should filter positive reviews', async () => {
      const mockReviews = [
        { id: 'r1', score: 1, title: 'Bad', text: 'Hate it' },
        { id: 'r2', score: 5, title: 'Good', text: 'Love it' },
        { id: 'r3', score: 4, title: 'Nice', text: 'Good' },
      ];

      (mockStore.reviews as jest.Mock).mockImplementation((params) => {
        if (params.page === 1) {
          return Promise.resolve(mockReviews);
        }
        return Promise.resolve([]);
      });
      mockCache.get.mockResolvedValue(null);

      const result = await tool.getTopPositiveReviews({ appId: '123', limit: 10 });

      expect(result).toHaveLength(2);
      expect(result.map((r) => r.rating)).toEqual([5, 4]);
    });
  });
});
