import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SyncQueueService } from './sync-queue.service';
import { webhookConfigMock } from '../../../tests/mocks/config.mock';

const fetchMock = vi.fn<typeof fetch>();

describe('SyncQueueService', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should send a signed message to the queue', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');

    // Act
    await new SyncQueueService(webhookConfigMock).publish({ activityId: '12345' });

    // Assert
    const [url, init] = fetchMock.mock.calls[0];
    const headers = new Headers(init?.headers);

    expect(url).toBe('https://sqs.test.com/project/queue');
    expect(init?.method).toBe('POST');
    expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
      Action: 'SendMessage',
      Version: '2012-11-05',
      QueueUrl: 'https://sqs.test.com/project/queue',
      MessageBody: '{"activityId":"12345"}',
    });
    expect(headers.get('content-type')).toBe('application/x-www-form-urlencoded; charset=utf-8');
    expect(headers.get('authorization')).toContain('/test-region/sqs/aws4_request');
    expect(timeoutSpy).toHaveBeenCalledExactlyOnceWith(1_500);
    timeoutSpy.mockRestore();
  });

  it('should throw when the queue rejects the message', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 403 }));

    // Act
    const result = new SyncQueueService(webhookConfigMock).publish({ activityId: '12345' });

    // Assert
    await expect(result).rejects.toThrow('[SyncQueueService.publish]');
  });
});
