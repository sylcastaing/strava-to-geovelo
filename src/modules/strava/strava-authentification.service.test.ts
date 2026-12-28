import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StravaAuthentificationService } from './strava-authentification.service';
import { configMock } from '../../../tests/mocks/config.mock';
import { jsonResponse } from '../../../tests/mocks/http.mock';
import { StravaCredentials } from './strava.model';

const mockCredentials: StravaCredentials = {
  access_token: 'valid-access-token',
  refresh_token: 'valid-refresh-token',
  expires_at: Math.round(new Date().getTime() / 1000 + 1000000),
};

const getCredentialsMock = vi.fn().mockResolvedValue(mockCredentials);
const saveCredentialsMock = vi.fn().mockResolvedValue(null);
const fetchMock = vi.fn<typeof fetch>();

vi.mock('./strava-credential-s3-storage.service.ts', () => ({
  StravaCredentialS3StorageService: vi.fn(function () {
    return {
      getCredentials: getCredentialsMock,
      saveCredentials: saveCredentialsMock,
    };
  }),
}));

describe('StravaAuthentificationService', () => {
  let service: StravaAuthentificationService;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    service = new StravaAuthentificationService(configMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('getCodeLink', () => {
    it('should return a valid link', () => {
      // Act & Assert
      expect(service.getCodeLink()).toBe(
        'https://www.strava.com/oauth/authorize?client_id=test-client-id&redirect_uri=http://localhost:3000&response_type=code&approval_prompt=auto&scope=activity:read_all',
      );
    });
  });

  describe('createCredentials', () => {
    it('should successfully create credentials', async () => {
      // Arrange
      const code = 'test-code';
      fetchMock.mockResolvedValue(jsonResponse(mockCredentials));

      // Act
      await service.createCredentials(code);

      // Assert
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://www.strava.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: 'test-client-id',
          client_secret: 'test-client-secret',
          grant_type: 'authorization_code',
          code,
        }),
        signal: expect.any(AbortSignal),
      });
      expect(saveCredentialsMock).toHaveBeenCalledExactlyOnceWith(mockCredentials);
    });

    it('should reject invalid credentials', async () => {
      // Arrange
      fetchMock.mockResolvedValue(jsonResponse({ access_token: 'incomplete' }));

      // Act
      const creation = service.createCredentials('test-code');

      // Assert
      await expect(creation).rejects.toThrow(
        /\[StravaAuthentificationService\.createCredentials\] POST .*invalid JSON body:.*refresh_token/,
      );
      expect(saveCredentialsMock).not.toHaveBeenCalled();
    });
  });

  describe('getAuthorizationHeaders', () => {
    it('should return a valid authorization header', async () => {
      // Act & Assert
      const headers = await service.getAuthorizationHeaders();

      expect(getCredentialsMock).toHaveResolvedWith(mockCredentials);
      expect(headers.get('Authorization')).toBe('Bearer valid-access-token');
    });

    it('should refresh if credentials are expired', async () => {
      // Arrange
      const expiredCredentials: StravaCredentials = {
        ...mockCredentials,
        expires_at: Math.round(new Date().getTime() / 1000 - 1000000),
      };
      const refreshedCredentials: StravaCredentials = {
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        expires_at: 1752324920,
      };

      getCredentialsMock.mockResolvedValueOnce(expiredCredentials);
      fetchMock.mockResolvedValue(jsonResponse(refreshedCredentials));

      // Act
      const headers = await service.getAuthorizationHeaders();

      // Assert
      expect(getCredentialsMock).toHaveResolvedWith(expiredCredentials);
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://www.strava.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: 'test-client-id',
          client_secret: 'test-client-secret',
          grant_type: 'refresh_token',
          refresh_token: 'valid-refresh-token',
        }),
        signal: expect.any(AbortSignal),
      });
      expect(saveCredentialsMock).toHaveBeenCalledExactlyOnceWith(refreshedCredentials);
      expect(headers.get('Authorization')).toBe('Bearer new-access-token');
    });
  });
});
