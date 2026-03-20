import axios from 'axios';
import * as cheerio from 'cheerio';
import { createLogger } from '../utils/logger';
import * as cache from '../utils/cache';

const logger = createLogger({ name: 'web-search-tool' });

/**
 * Результат поиска.
 */
export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

/**
 * Контент страницы.
 */
export interface PageContent {
  url: string;
  title: string;
  text: string;
  links: string[];
}

/**
 * Инструмент для веб-поиска и парсинга страниц.
 */
export class WebSearchTool {
  private readonly userAgent = 'fitapp-agents/1.0';

  /**
   * Выполняет поиск через DuckDuckGo Instant Answer API.
   *
   * @param params - Параметры поиска
   * @param params.query - Поисковый запрос
   * @param params.limit - Максимальное количество результатов (по умолчанию 10)
   * @returns Список результатов поиска
   */
  async search(params: { query: string; limit?: number }): Promise<SearchResult[]> {
    const { query, limit = 10 } = params;
    const cacheKey = `web-search-${query}`;

    const cached = await cache.get<SearchResult[]>({ key: cacheKey });
    if (cached) {
      return cached;
    }

    try {
      logger.debug({ query }, 'Performing DuckDuckGo search');
      const response = await axios.get('https://api.duckduckgo.com/', {
        params: {
          q: query,
          format: 'json',
          no_html: 1,
          skip_disambig: 1,
        },
        headers: {
          'User-Agent': this.userAgent,
        },
      });

      const data = response.data;
      const results: SearchResult[] = [];

      // Обработка Abstract (если есть)
      if (data.AbstractURL && data.AbstractText) {
        results.push({
          title: data.Heading || data.AbstractSource,
          url: data.AbstractURL,
          snippet: data.AbstractText,
        });
      }

      // Обработка RelatedTopics
      if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
        for (const topic of data.RelatedTopics) {
          // Пропускаем категории (они не имеют FirstURL)
          if (topic.Topics) continue;

          if (topic.FirstURL && topic.Text) {
            // Пытаемся извлечь заголовок из Text (обычно это "Title - Snippet" или просто текст)
            // В DDG API Text часто содержит и то и другое.
            // Для простоты используем Text как snippet, а title извлекаем из Result (HTML) или берем начало Text.
            // Но Result содержит HTML <a href="...">Title</a>
            
            let title = topic.Text;
            if (topic.Result) {
              const $ = cheerio.load(topic.Result);
              title = $('a').text() || topic.Text;
            }

            results.push({
              title: title,
              url: topic.FirstURL,
              snippet: topic.Text,
            });
          }
        }
      }

      const limitedResults = results.slice(0, limit);
      
      // Кэшируем на 6 часов
      await cache.set({ key: cacheKey, value: limitedResults, ttlHours: 6 });

      return limitedResults;
    } catch (error) {
      logger.error({ error, query }, 'Error performing search');
      throw error;
    }
  }

  /**
   * Загружает и парсит страницу.
   *
   * @param params - Параметры запроса
   * @param params.url - URL страницы
   * @returns Контент страницы
   */
  async fetchPage(params: { url: string }): Promise<PageContent> {
    const { url } = params;
    const cacheKey = `web-page-${url}`;

    const cached = await cache.get<PageContent>({ key: cacheKey });
    if (cached) {
      return cached;
    }

    try {
      logger.debug({ url }, 'Fetching page content');
      const response = await axios.get(url, {
        headers: {
          'User-Agent': this.userAgent,
        },
        timeout: 10000, // 10 секунд
      });

      const html = response.data;
      const $ = cheerio.load(html);

      // Удаляем ненужные элементы
      $('script, style, nav, footer, iframe, noscript').remove();

      const title = $('title').text().trim();
      
      // Извлекаем основной текст
      // Можно использовать $('body').text(), но это может быть грязно.
      // Попробуем взять текст из body, предварительно удалив лишнее.
      const text = $('body').text().replace(/\s+/g, ' ').trim();

      // Извлекаем ссылки
      const links: string[] = [];
      $('a[href]').each((_, element) => {
        const href = $(element).attr('href');
        if (href && (href.startsWith('http') || href.startsWith('https'))) {
          links.push(href);
        }
      });

      const content: PageContent = {
        url,
        title,
        text,
        links: [...new Set(links)], // Уникальные ссылки
      };

      // Кэшируем на 24 часа
      await cache.set({ key: cacheKey, value: content, ttlHours: 24 });

      return content;
    } catch (error) {
      logger.error({ error, url }, 'Error fetching page');
      throw error;
    }
  }

  /**
   * Ищет по Reddit через DuckDuckGo.
   *
   * @param params - Параметры поиска
   * @param params.query - Поисковый запрос
   * @param params.subreddits - Список сабреддитов (опционально)
   * @param params.limit - Лимит результатов
   * @returns Результаты поиска
   */
  async searchReddit(params: {
    query: string;
    subreddits?: string[];
    limit?: number;
  }): Promise<SearchResult[]> {
    const {
      query,
      subreddits = ['fitness', 'GYM', 'bodybuilding', 'loseit'],
      limit,
    } = params;

    const siteFilter = subreddits.length > 0
      ? `site:reddit.com (${subreddits.map(s => `r/${s}`).join(' OR ')})`
      : 'site:reddit.com';

    const fullQuery = `${query} ${siteFilter}`;
    
    return this.search({ query: fullQuery, limit });
  }
}
