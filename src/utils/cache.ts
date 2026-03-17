import fs from 'fs/promises';
import path from 'path';
import { createLogger } from './logger.js';

const logger = createLogger({ name: 'cache' });

const CACHE_DIR = path.resolve(process.cwd(), 'data/cache');
const DEFAULT_TTL_HOURS = parseInt(process.env.CACHE_TTL_HOURS || '24', 10);

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Инициализирует директорию кэша.
 */
async function ensureCacheDir(): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
  } catch (error) {
    logger.error({ error }, 'Failed to create cache directory');
    throw error;
  }
}

/**
 * Получает путь к файлу кэша по ключу.
 * @param key - Ключ кэша
 */
function getCacheFilePath(key: string): string {
  // Санитизация ключа для использования в имени файла
  const safeKey = key.replace(/[^a-z0-9-]/gi, '_');
  return path.join(CACHE_DIR, `${safeKey}.json`);
}

/**
 * Получает значение из кэша.
 * Если значение не найдено или истек срок действия, возвращает null.
 *
 * @param params - Параметры запроса
 * @param params.key - Ключ кэша
 * @returns Значение из кэша или null
 */
export async function get<T>(params: { key: string }): Promise<T | null> {
  const { key } = params;
  const filePath = getCacheFilePath(key);

  try {
    const data = await fs.readFile(filePath, 'utf-8');
    const entry: CacheEntry<T> = JSON.parse(data);

    if (Date.now() > entry.expiresAt) {
      logger.debug({ key }, 'Cache expired');
      await fs.unlink(filePath).catch(() => {}); // Удаляем просроченный файл
      return null;
    }

    logger.debug({ key }, 'Cache hit');
    return entry.value;
  } catch (error) {
    // Если файл не найден или ошибка парсинга - считаем, что кэша нет
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn({ key, error }, 'Error reading cache');
    }
    return null;
  }
}

/**
 * Сохраняет значение в кэш.
 *
 * @param params - Параметры сохранения
 * @param params.key - Ключ кэша
 * @param params.value - Значение для сохранения
 * @param params.ttlHours - Время жизни в часах (по умолчанию из env или 24)
 */
export async function set<T>(params: {
  key: string;
  value: T;
  ttlHours?: number;
}): Promise<void> {
  const { key, value, ttlHours = DEFAULT_TTL_HOURS } = params;
  
  await ensureCacheDir();
  
  const filePath = getCacheFilePath(key);
  const expiresAt = Date.now() + ttlHours * 60 * 60 * 1000;
  
  const entry: CacheEntry<T> = {
    value,
    expiresAt,
  };

  try {
    await fs.writeFile(filePath, JSON.stringify(entry, null, 2), 'utf-8');
    logger.debug({ key, ttlHours }, 'Cache set');
  } catch (error) {
    logger.error({ key, error }, 'Error writing cache');
    throw error;
  }
}

/**
 * Удаляет значение из кэша.
 *
 * @param params - Параметры удаления
 * @param params.key - Ключ кэша
 */
export async function invalidate(params: { key: string }): Promise<void> {
  const { key } = params;
  const filePath = getCacheFilePath(key);

  try {
    await fs.unlink(filePath);
    logger.debug({ key }, 'Cache invalidated');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn({ key, error }, 'Error invalidating cache');
    }
  }
}
