import { signRequest } from '../../aws-signature';
import { WebhookConfig } from '../../config';
import { fetchEmpty } from '../../http';
import { SyncMessage } from './sync-queue.model';

const CONTENT_TYPE = 'application/x-www-form-urlencoded; charset=utf-8';

export class SyncQueueService {
  constructor(private readonly config: WebhookConfig) {}

  async publish(message: SyncMessage): Promise<void> {
    const { url, ...credentials } = this.config.queue;
    const body = new URLSearchParams({
      Action: 'SendMessage',
      Version: '2012-11-05',
      QueueUrl: url,
      MessageBody: JSON.stringify(message),
    }).toString();

    await fetchEmpty({
      operation: 'SyncQueueService.publish',
      url,
      init: {
        method: 'POST',
        headers: signRequest({
          service: 'sqs',
          credentials,
          method: 'POST',
          url,
          payload: { body, contentType: CONTENT_TYPE },
        }),
        body,
      },
      // Strava expects an answer within 2 seconds and retries otherwise
      timeoutMs: 1_500,
    });
  }
}
