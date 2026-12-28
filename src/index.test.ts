import { beforeEach, describe, expect, vi } from 'vitest';
import { configMock, webhookConfigMock } from '../tests/mocks/config.mock';
import { SyncService } from './sync.service';
import { parseConfig } from './config';
import { handler, syncHandler, webhookHandler } from './index';
import { StrautomatorService } from './modules/strautomator/strautomator.service';

vi.mock('./config', () => ({
  parseConfig: vi.fn().mockReturnValue(configMock),
  parseWebhookConfig: vi.fn().mockReturnValue(webhookConfigMock),
}));

const syncActivityMock = vi.fn();
const syncActivityFromIdMock = vi.fn();

vi.mock('./sync.service', () => ({
  SyncService: vi.fn(function () {
    return {
      syncActivity: syncActivityMock,
      syncActivityFromId: syncActivityFromIdMock,
    };
  }),
}));

const parseWebhookSpy = vi.spyOn(StrautomatorService.prototype, 'parseWebhookPayload');

describe('Function handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST resquest', () => {
    it('should sync activity', async () => {
      const event = {
        httpMethod: 'POST',
        body: JSON.stringify({
          id: '12345',
          name: 'Morning Ride',
          dateStart: '2025-07-02T08:30:00.000Z',
        }),
      };

      const result = await handler(event as any);

      expect(parseConfig).toHaveBeenCalledOnce();
      expect(parseWebhookSpy).toHaveBeenCalledOnce();
      expect(SyncService).toHaveBeenCalledExactlyOnceWith(configMock);
      expect(syncActivityMock).toHaveBeenCalledExactlyOnceWith({
        id: '12345',
        name: 'Morning Ride',
        start_date: '2025-07-02T08:30:00.000Z',
      });

      expect(result).toEqual({ statusCode: 204 });
    });

    it('should handle webhook parsing errors', async () => {
      const event = {
        httpMethod: 'POST',
        body: JSON.stringify({
          id: '12345',
          name: '',
        }),
      };

      await expect(handler(event as any)).rejects.toThrow();

      expect(parseConfig).toHaveBeenCalledOnce();
      expect(parseWebhookSpy).toHaveBeenCalledOnce();
      expect(SyncService).toHaveBeenCalledExactlyOnceWith(configMock);
      expect(syncActivityMock).not.toHaveBeenCalled();
    });
  });

  describe('Not a POST request', () => {
    it('should return 405', async () => {
      const event = {
        httpMethod: 'GET',
      };

      const result = await handler(event as any);

      expect(result).toEqual({ statusCode: 405 });
    });
  });
});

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
