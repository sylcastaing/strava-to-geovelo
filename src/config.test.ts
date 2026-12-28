import { afterEach, describe, expect, it } from 'vitest';
import { parseConfig, parseWebhookConfig } from './config';

describe('config', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should parse and validate env variables', () => {
    vi.stubEnv('STRAVA_CLIENT_ID', 'test_client_id');
    vi.stubEnv('STRAVA_CLIENT_SECRET', 'test_client_secret');
    vi.stubEnv('GEOVELO_AUTHENTIFICATION', 'test_auth');
    vi.stubEnv('GEOVELO_API_KEY', 'test_api_key');
    vi.stubEnv('GEOVELO_SOURCE', 'test_source');
    vi.stubEnv('STORAGE_ENDPOINT', 'https://test.com');
    vi.stubEnv('STORAGE_REGION', 'us-east-1');
    vi.stubEnv('STORAGE_ACCESS_KEY_ID', 'test_access_key');
    vi.stubEnv('STORAGE_SECRET_ACCESS_KEY', 'test_secret_key');
    vi.stubEnv('STORAGE_CREDENTIAL_PATH', '/path/to/credentials');

    const config = parseConfig();

    expect(config).toEqual({
      strava: {
        clientId: 'test_client_id',
        clientSecret: 'test_client_secret',
      },
      geovelo: {
        authentification: 'test_auth',
        apiKey: 'test_api_key',
        source: 'test_source',
      },
      storage: {
        endpoint: 'https://test.com',
        region: 'us-east-1',
        accessKeyId: 'test_access_key',
        secretAccessKey: 'test_secret_key',
        credentialPath: '/path/to/credentials',
      },
    });
  });

  it('should throw error when required env variables are missing', () => {
    vi.stubEnv('STRAVA_CLIENT_ID', 'test_client_id');
    vi.stubEnv('STRAVA_CLIENT_SECRET', 'test_client_secret');

    expect(() => parseConfig()).toThrow();
  });
});

describe('webhook config', () => {
  const stubWebhookEnvs = () => {
    vi.stubEnv('WEBHOOK_PATH_SECRET', 'path-secret-0123456789-0123456789');
    vi.stubEnv('WEBHOOK_VERIFY_TOKEN', 'verify-token-0123456789-0123456789');
    vi.stubEnv('STRAVA_ATHLETE_ID', '134815');
    vi.stubEnv('QUEUE_URL', 'https://sqs.test.com/project/queue');
    vi.stubEnv('QUEUE_REGION', 'fr-par');
    vi.stubEnv('QUEUE_ACCESS_KEY_ID', 'test_access_key');
    vi.stubEnv('QUEUE_SECRET_ACCESS_KEY', 'test_secret_key');
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should parse env variables without the sync secrets', () => {
    // Arrange
    stubWebhookEnvs();

    // Act
    const config = parseWebhookConfig();

    // Assert
    expect(config).toEqual({
      pathSecret: 'path-secret-0123456789-0123456789',
      verifyToken: 'verify-token-0123456789-0123456789',
      athleteId: 134815,
      queue: {
        url: 'https://sqs.test.com/project/queue',
        region: 'fr-par',
        accessKeyId: 'test_access_key',
        secretAccessKey: 'test_secret_key',
      },
    });
  });

  it.each(['WEBHOOK_PATH_SECRET', 'WEBHOOK_VERIFY_TOKEN'])('should reject an empty %s', name => {
    // Arrange
    stubWebhookEnvs();
    vi.stubEnv(name, '');

    // Act & Assert
    expect(() => parseWebhookConfig()).toThrow();
  });
});
