import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StravaCredentialS3StorageService } from './strava-credential-s3-storage.service';
import { configMock } from '../../../tests/mocks/config.mock';
import { jsonResponse } from '../../../tests/mocks/http.mock';
import { StravaCredentials } from './strava.model';
import aws4 from 'aws4';

const fetchMock = vi.fn<typeof fetch>();

describe('StravaCredentialS3StorageService', () => {
  let service: StravaCredentialS3StorageService;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    service = new StravaCredentialS3StorageService(configMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('getCredentials', () => {
    it('should successfully retrieve credentials from S3', async () => {
      // Arrange
      const mockCredentials: StravaCredentials = {
        access_token: 'valid-access-token',
        refresh_token: 'valid-refresh-token',
        expires_at: 1234567890,
      };
      fetchMock.mockResolvedValue(jsonResponse(mockCredentials));
      const aws4Spy = vi.spyOn(aws4, 'sign');

      // Act
      const result = await service.getCredentials();

      // Assert
      expect(result).toEqual(mockCredentials);
      expect(aws4Spy).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          host: 'test.com',
          method: 'GET',
          path: '/test/path',
          region: 'test-region',
          service: 's3',
        }),
        expect.objectContaining({
          accessKeyId: 'test-access-key',
          secretAccessKey: 'test-secret-key',
        }),
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [url, init] = fetchMock.mock.calls[0];
      const headers = new Headers(init?.headers);

      expect(url).toBe('https://test.com/test/path');
      expect(headers.get('host')).toBe('test.com');
      expect(headers.get('authorization')).toContain('AWS4-HMAC-SHA256');
    });

    it('should reject invalid credentials', async () => {
      // Arrange
      fetchMock.mockResolvedValue(jsonResponse({ access_token: 'incomplete' }));

      // Act
      const credentials = service.getCredentials();

      // Assert
      await expect(credentials).rejects.toThrow(
        /\[StravaCredentialS3StorageService\.getCredentials\] GET .*invalid JSON body:.*refresh_token/,
      );
    });
  });

  describe('saveCredentials', () => {
    it('should successfully save credentials to S3', async () => {
      // Arrange
      const mockCredentials: StravaCredentials = {
        access_token: 'valid-access-token',
        refresh_token: 'valid-refresh-token',
        expires_at: 1234567890,
      };
      fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
      const aws4Spy = vi.spyOn(aws4, 'sign');

      // Act
      await service.saveCredentials(mockCredentials);

      // Assert
      expect(aws4Spy).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          host: 'test.com',
          method: 'PUT',
          path: '/test/path',
          region: 'test-region',
          service: 's3',
        }),
        expect.objectContaining({
          accessKeyId: 'test-access-key',
          secretAccessKey: 'test-secret-key',
        }),
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [url, init] = fetchMock.mock.calls[0];
      const headers = new Headers(init?.headers);

      expect(url).toBe('https://test.com/test/path');
      expect(init?.method).toBe('PUT');
      expect(init?.body).toBe(JSON.stringify(mockCredentials));
      expect(headers.get('content-type')).toBe('application/json');
      expect(headers.get('authorization')).toContain('AWS4-HMAC-SHA256');
    });
  });
});
