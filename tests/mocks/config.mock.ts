import { Config, WebhookConfig } from '../../src/config';

export const configMock: Config = {
  strava: {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
  },
  geovelo: {
    authentification: 'test-auth',
    apiKey: 'test-api-key',
    source: 'test-source',
  },
  storage: {
    endpoint: 'https://test.com',
    region: 'test-region',
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
    credentialPath: '/test/path',
  },
};

export const webhookConfigMock: WebhookConfig = {
  pathSecret: 'test-path-secret-0123456789-abcdef',
  verifyToken: 'test-verify-token-0123456789-abcdef',
  athleteId: 134815,
  queue: {
    url: 'https://sqs.test.com/project/queue',
    region: 'test-region',
    accessKeyId: 'test-queue-access-key',
    secretAccessKey: 'test-queue-secret-key',
  },
};
