import { beforeEach, describe, expect, vi } from 'vitest';
import { configMock, webhookConfigMock } from '../tests/mocks/config.mock';
import { parseConfig } from './config';
import { syncHandler, webhookHandler } from './index';

vi.mock('./config', () => ({
  parseConfig: vi.fn().mockReturnValue(configMock),
  parseWebhookConfig: vi.fn().mockReturnValue(webhookConfigMock),
}));

const syncActivityFromIdMock = vi.fn();

vi.mock('./sync.service', () => ({
  SyncService: vi.fn(function () {
    return {
      syncActivityFromId: syncActivityFromIdMock,
    };
  }),
}));

describe('Webhook handler', () => {
  it('should answer without loading the sync config', async () => {
    // Arrange
    vi.clearAllMocks();
    const event = { httpMethod: 'POST', path: '/wrong-secret', queryStringParameters: null, body: '{}' };

    // Act
    const result = await webhookHandler(event as any);

    // Assert
    expect(result).toEqual({ statusCode: 404 });
    expect(parseConfig).not.toHaveBeenCalled();
  });
});

describe('Sync handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('should sync the activity of the message', async () => {
    // Arrange
    syncActivityFromIdMock.mockResolvedValue(undefined);

    // Act
    const result = await syncHandler({ body: '{"activityId":"12345"}' } as any);

    // Assert
    expect(result).toEqual({ statusCode: 204 });
    expect(syncActivityFromIdMock).toHaveBeenCalledExactlyOnceWith('12345');
  });

  it('should answer 500 when the sync fails so that the message is retried', async () => {
    // Arrange
    syncActivityFromIdMock.mockRejectedValue(new Error('Strava unavailable'));

    // Act
    const result = await syncHandler({ body: '{"activityId":"12345"}' } as any);

    // Assert
    expect(result).toEqual({ statusCode: 500 });
  });

  it.each(['', '{invalid', '{}', '{"activityId":"../athlete"}'])('should reject the message %j', async body => {
    // Act
    const result = await syncHandler({ body } as any);

    // Assert
    expect(result).toEqual({ statusCode: 500 });
    expect(syncActivityFromIdMock).not.toHaveBeenCalled();
  });
});
