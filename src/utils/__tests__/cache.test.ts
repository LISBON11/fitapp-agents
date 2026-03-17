import fs from 'fs/promises';
import path from 'path';
import { get, set, invalidate } from '../cache.js';

// Mock fs/promises
jest.mock('fs/promises');

describe('Cache Utils', () => {
  const mockFs = fs as jest.Mocked<typeof fs>;
  const CACHE_DIR = path.resolve(process.cwd(), 'data/cache');

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CACHE_TTL_HOURS = '24';
  });

  describe('set', () => {
    it('should write data to cache file', async () => {
      const key = 'test-key';
      const value = { foo: 'bar' };
      
      await set({ key, value });

      expect(mockFs.mkdir).toHaveBeenCalledWith(CACHE_DIR, { recursive: true });
      
      const writeCall = mockFs.writeFile.mock.calls[0];
      const content = JSON.parse(writeCall[1] as string);
      expect(content.value).toEqual(value);
      expect(writeCall[2]).toBe('utf-8');
    });

    it('should respect custom TTL', async () => {
      const key = 'ttl-key';
      const value = 'data';
      const ttlHours = 1;
      
      const now = Date.now();
      jest.spyOn(Date, 'now').mockReturnValue(now);

      await set({ key, value, ttlHours });

      const expectedExpiresAt = now + ttlHours * 60 * 60 * 1000;
      
      const writeCall = mockFs.writeFile.mock.calls[0];
      const content = JSON.parse(writeCall[1] as string);
      expect(content.expiresAt).toBe(expectedExpiresAt);
    });
  });

  describe('get', () => {
    it('should return cached value if valid', async () => {
      const key = 'valid-key';
      const value = { data: 'test' };
      const expiresAt = Date.now() + 10000;
      
      mockFs.readFile.mockResolvedValue(JSON.stringify({ value, expiresAt }));

      const result = await get({ key });
      
      expect(result).toEqual(value);
    });

    it('should return null and delete file if expired', async () => {
      const key = 'expired-key';
      const value = { data: 'old' };
      const expiresAt = Date.now() - 10000;
      
      mockFs.readFile.mockResolvedValue(JSON.stringify({ value, expiresAt }));

      const result = await get({ key });
      
      expect(result).toBeNull();
      expect(mockFs.unlink).toHaveBeenCalled();
    });

    it('should return null if file not found', async () => {
      const key = 'missing-key';
      const error = new Error('ENOENT');
      (error as any).code = 'ENOENT';
      
      mockFs.readFile.mockRejectedValue(error);

      const result = await get({ key });
      
      expect(result).toBeNull();
    });
  });

  describe('invalidate', () => {
    it('should delete cache file', async () => {
      const key = 'delete-key';
      
      await invalidate({ key });
      
      expect(mockFs.unlink).toHaveBeenCalledWith(expect.stringContaining('delete-key.json'));
    });

    it('should ignore ENOENT error', async () => {
      const key = 'missing-delete-key';
      const error = new Error('ENOENT');
      (error as any).code = 'ENOENT';
      
      mockFs.unlink.mockRejectedValue(error);

      await expect(invalidate({ key })).resolves.not.toThrow();
    });
  });
});
