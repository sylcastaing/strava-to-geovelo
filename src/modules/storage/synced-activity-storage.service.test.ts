import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncedActivityStorageService } from './synced-activity-storage.service';
import { configMock } from '../../../tests/mocks/config.mock';
import { z } from 'zod';
import { jsonResponse } from '../../../tests/mocks/http.mock';

const fetchMock = vi.fn<typeof fetch>();

describe('SyncedActivityStorageService', () => {
  let service: SyncedActivityStorageService;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    service = new SyncedActivityStorageService(configMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('isSynced', () => {
    it('should return true when the marker exists', async () => {
      // Arrange
      fetchMock.mockResolvedValue(jsonResponse({ syncedAt: '2025-07-02T12:18:10.000Z' }));

      // Act
      const result = await service.isSynced('12345');

      // Assert
      expect(result).toBe(true);

      const [url, init] = fetchMock.mock.calls[0];

      expect(url).toBe('https://test.com/synced/12345');
      expect(init?.method).toBe('GET');
      expect(new Headers(init?.headers).get('authorization')).toContain('AWS4-HMAC-SHA256');
    });

    it('should return false when the marker does not exist', async () => {
      // Arrange
      fetchMock.mockResolvedValue(new Response(null, { status: 404 }));

      // Act
      const result = await service.isSynced('12345');

      // Assert
      expect(result).toBe(false);
    });

    it.each([403, 500])('should throw on HTTP %i instead of assuming a missing marker', async status => {
      // Arrange
      fetchMock.mockResolvedValue(new Response(null, { status }));

      // Act
      const result = service.isSynced('12345');

      // Assert
      await expect(result).rejects.toThrow(`[SyncedActivityStorageService.isSynced]`);
    });
  });

  describe('markAsSynced', () => {
    it('should write the marker', async () => {
      // Arrange
      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

      // Act
      await service.markAsSynced('12345');

      // Assert
      const [url, init] = fetchMock.mock.calls[0];

      expect(url).toBe('https://test.com/synced/12345');
      expect(init?.method).toBe('PUT');
      const body = z.string().parse(init?.body);
      const payloadHash = createHash('sha256').update(body).digest('hex');

      expect(body).toContain('syncedAt');
      expect(new Headers(init?.headers).get('x-amz-content-sha256')).toBe(payloadHash);
      expect(new Headers(init?.headers).get('authorization')).toContain('AWS4-HMAC-SHA256');
    });

    it('should throw when the marker cannot be written', async () => {
      // Arrange
      fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

      // Act
      const result = service.markAsSynced('12345');

      // Assert
      await expect(result).rejects.toThrow('[SyncedActivityStorageService.markAsSynced]');
    });
  });
});
