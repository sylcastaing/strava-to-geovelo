import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StravaWebhookService, WebhookRequest } from './strava-webhook.service';
import { webhookConfigMock } from '../../../tests/mocks/config.mock';

const publishMock = vi.fn();

vi.mock('../queue/sync-queue.service', () => ({
  SyncQueueService: vi.fn(function () {
    return { publish: publishMock };
  }),
}));

const activityCreated = {
  object_type: 'activity',
  aspect_type: 'create',
  object_id: 1360128428,
  owner_id: 134815,
  subscription_id: 120475,
  event_time: 1516126040,
  updates: {},
};

const createRequest = (overrides: Partial<WebhookRequest> = {}): WebhookRequest => ({
  httpMethod: 'POST',
  path: `/${webhookConfigMock.pathSecret}`,
  queryStringParameters: null,
  body: JSON.stringify(activityCreated),
  ...overrides,
});

describe('StravaWebhookService', () => {
  let service: StravaWebhookService;

  beforeEach(() => {
    publishMock.mockReset();
    service = new StravaWebhookService(webhookConfigMock);
  });

  it.each(['GET', 'POST', 'PUT'])('should answer 404 to a %s with a wrong path secret', async httpMethod => {
    // Arrange
    const request = createRequest({ httpMethod, path: '/wrong' });

    // Act
    const result = await service.handle(request);

    // Assert
    expect(result).toEqual({ statusCode: 404 });
    expect(publishMock).not.toHaveBeenCalled();
  });

  it('should answer 405 to other methods', async () => {
    // Arrange
    const request = createRequest({ httpMethod: 'DELETE' });

    // Act
    const result = await service.handle(request);

    // Assert
    expect(result).toEqual({ statusCode: 405 });
  });

  describe('subscription validation', () => {
    const validParameters = {
      'hub.mode': 'subscribe',
      'hub.verify_token': webhookConfigMock.verifyToken,
      'hub.challenge': '15f7d1a91c1f40f8',
    };

    it('should echo the challenge', async () => {
      // Arrange
      const request = createRequest({ httpMethod: 'GET', queryStringParameters: validParameters });

      // Act
      const result = await service.handle(request);

      // Assert
      expect(result).toEqual({
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: '{"hub.challenge":"15f7d1a91c1f40f8"}',
      });
    });

    it.each([
      { label: 'a wrong verify token', queryStringParameters: { ...validParameters, 'hub.verify_token': 'wrong' } },
      { label: 'a wrong mode', queryStringParameters: { ...validParameters, 'hub.mode': 'unsubscribe' } },
      { label: 'no parameters', queryStringParameters: null },
    ])('should answer 403 with $label', async ({ queryStringParameters }) => {
      // Arrange
      const request = createRequest({ httpMethod: 'GET', queryStringParameters });

      // Act
      const result = await service.handle(request);

      // Assert
      expect(result).toEqual({ statusCode: 403 });
    });
  });

  describe('event reception', () => {
    it('should queue a created activity', async () => {
      // Arrange
      publishMock.mockResolvedValue(undefined);

      // Act
      const result = await service.handle(createRequest());

      // Assert
      expect(result).toEqual({ statusCode: 200 });
      expect(publishMock).toHaveBeenCalledExactlyOnceWith({ activityId: '1360128428' });
    });

    it.each([
      { label: 'an activity update', overrides: { aspect_type: 'update' } },
      { label: 'an activity deletion', overrides: { aspect_type: 'delete' } },
      { label: 'an athlete event', overrides: { object_type: 'athlete' } },
      { label: 'another athlete', overrides: { owner_id: 1 } },
    ])('should acknowledge without queueing $label', async ({ overrides }) => {
      // Arrange
      const request = createRequest({ body: JSON.stringify({ ...activityCreated, ...overrides }) });

      // Act
      const result = await service.handle(request);

      // Assert
      expect(result).toEqual({ statusCode: 200 });
      expect(publishMock).not.toHaveBeenCalled();
    });

    it.each(['', '{invalid', '{}', JSON.stringify({ ...activityCreated, object_id: '../athlete' })])(
      'should answer 400 to the invalid body %j',
      async body => {
        // Arrange
        const request = createRequest({ body });

        // Act
        const result = await service.handle(request);

        // Assert
        expect(result).toEqual({ statusCode: 400 });
        expect(publishMock).not.toHaveBeenCalled();
      },
    );

    it('should answer 500 when the queue fails so that Strava retries', async () => {
      // Arrange
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      publishMock.mockRejectedValue(new Error('Queue unavailable'));

      // Act
      const result = await service.handle(createRequest());

      // Assert
      expect(result).toEqual({ statusCode: 500 });
      consoleSpy.mockRestore();
    });
  });
});
