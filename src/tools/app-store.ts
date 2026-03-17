import * as store from 'app-store-scraper';
import { createLogger } from '../utils/logger.js';
import * as cache from '../utils/cache.js';

/**
 * Информация о приложении из App Store.
 */
export interface AppInfo {
  id: number;
  name: string;
  description: string;
  rating: number;
  reviewCount: number;
  version: string;
  releaseDate: string;
  developer: string;
  price: number;
  categories: string[];
}

/**
 * Отзыв о приложении.
 */
export interface AppReview {
  id: string;
  userName: string;
  rating: number;
  title: string;
  text: string;
  date: string;
}

/**
 * Результат поиска приложений.
 */
export interface AppSearchResult {
  apps: AppInfo[];
}

/**
 * Инструмент для работы с App Store.
 * Позволяет искать приложения, получать информацию о них и читать отзывы.
 */
export class AppStoreTool {
  private readonly logger = createLogger({ name: 'app-store-tool' });

  /**
   * Ищет приложения по запросу.
   *
   * @param params - Параметры поиска
   * @returns Результаты поиска
   */
  async searchApps(params: {
    query: string;
    country?: string;
    limit?: number;
  }): Promise<AppSearchResult> {
    const { query, country = 'us', limit = 10 } = params;
    const cacheKey = `app-store-search-${query}-${country}`;

    this.logger.info({ query, country, limit }, 'Searching apps');

    const cached = await cache.get<AppSearchResult>({ key: cacheKey });
    if (cached) {
      return cached;
    }

    try {
      const results = await store.search({
        term: query,
        num: limit,
        country,
      });

      const apps: AppInfo[] = results.map((app) => ({
        id: app.id,
        name: app.title,
        description: app.description,
        rating: app.score,
        reviewCount: app.reviews,
        version: app.version,
        releaseDate: app.released,
        developer: app.developer,
        price: app.price,
        categories: app.genres,
      }));

      const result = { apps };
      await cache.set({ key: cacheKey, value: result });

      return result;
    } catch (error) {
      this.logger.error({ error, query }, 'Failed to search apps');
      throw error;
    }
  }

  /**
   * Получает метаданные приложения.
   *
   * @param params - ID приложения и страна
   * @returns Информация о приложении
   */
  async getAppInfo(params: { appId: string; country?: string }): Promise<AppInfo> {
    const { appId, country = 'us' } = params;
    const cacheKey = `app-store-info-${appId}-${country}`;

    this.logger.info({ appId, country }, 'Getting app info');

    const cached = await cache.get<AppInfo>({ key: cacheKey });
    if (cached) {
      return cached;
    }

    try {
      // app-store-scraper expects numeric ID or string ID?
      // The type definition says id: string | number.
      // Usually it's the numeric ID.
      const appData = await store.app({
        id: appId,
        country,
      });

      const info: AppInfo = {
        id: appData.id,
        name: appData.title,
        description: appData.description,
        rating: appData.score,
        reviewCount: appData.reviews,
        version: appData.version,
        releaseDate: appData.released,
        developer: appData.developer,
        price: appData.price,
        categories: appData.genres,
      };

      await cache.set({ key: cacheKey, value: info });

      return info;
    } catch (error) {
      this.logger.error({ error, appId }, 'Failed to get app info');
      throw error;
    }
  }

  /**
   * Получает отзывы о приложении.
   *
   * @param params - Параметры получения отзывов
   * @returns Список отзывов
   */
  async getReviews(params: {
    appId: string;
    country?: string;
    page?: number;
    sortBy?: 'recent' | 'helpful';
  }): Promise<AppReview[]> {
    const { appId, country = 'us', page = 1, sortBy = 'recent' } = params;
    const cacheKey = `app-store-reviews-${appId}-${country}-${page}-${sortBy}`;

    this.logger.info({ appId, country, page, sortBy }, 'Getting reviews');

    const cached = await cache.get<AppReview[]>({ key: cacheKey });
    if (cached) {
      return cached;
    }

    try {
      const reviewsData = await store.reviews({
        id: appId,
        country,
        page,
        sort: sortBy === 'recent' ? store.sort.RECENT : store.sort.HELPFUL,
      });

      const reviews: AppReview[] = reviewsData.map((review) => ({
        id: review.id,
        userName: review.userName,
        rating: review.score,
        title: review.title,
        text: review.text,
        date: review.updated, // or create date if available, but updated is standard
      }));

      await cache.set({ key: cacheKey, value: reviews });

      return reviews;
    } catch (error) {
      this.logger.error({ error, appId }, 'Failed to get reviews');
      throw error;
    }
  }

  /**
   * Возвращает отзывы с рейтингом 1-2 звезды.
   *
   * @param params - Параметры фильтрации
   * @returns Список негативных отзывов
   */
  async getTopNegativeReviews(params: {
    appId: string;
    country?: string;
    limit?: number;
  }): Promise<AppReview[]> {
    const { appId, country = 'us', limit = 10 } = params;
    // We fetch recent reviews and filter.
    // Note: app-store-scraper doesn't support filtering by rating in API directly,
    // so we have to fetch enough reviews and filter.
    // Or we can fetch multiple pages.
    // For simplicity, we'll fetch up to 5 pages (250 reviews usually) and filter.

    this.logger.info({ appId, country, limit }, 'Getting top negative reviews');

    let allReviews: AppReview[] = [];
    for (let page = 1; page <= 5; page++) {
      const reviews = await this.getReviews({ appId, country, page, sortBy: 'recent' });
      allReviews = allReviews.concat(reviews);
      if (reviews.length === 0) break;
    }

    const negativeReviews = allReviews
      .filter((r) => r.rating <= 2)
      .slice(0, limit);

    return negativeReviews;
  }

  /**
   * Возвращает отзывы с рейтингом 4-5 звёзд.
   *
   * @param params - Параметры фильтрации
   * @returns Список позитивных отзывов
   */
  async getTopPositiveReviews(params: {
    appId: string;
    country?: string;
    limit?: number;
  }): Promise<AppReview[]> {
    const { appId, country = 'us', limit = 10 } = params;

    this.logger.info({ appId, country, limit }, 'Getting top positive reviews');

    let allReviews: AppReview[] = [];
    for (let page = 1; page <= 5; page++) {
      const reviews = await this.getReviews({ appId, country, page, sortBy: 'helpful' }); // Helpful usually correlates with positive
      allReviews = allReviews.concat(reviews);
      if (reviews.length === 0) break;
    }

    const positiveReviews = allReviews
      .filter((r) => r.rating >= 4)
      .slice(0, limit);

    return positiveReviews;
  }
}
