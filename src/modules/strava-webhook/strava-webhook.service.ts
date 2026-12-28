import { createHash, timingSafeEqual } from 'node:crypto';
import { WebhookConfig } from '../../config';
import { SyncQueueService } from '../queue/sync-queue.service';
import { StravaSubscriptionValidation, StravaWebhookEvent } from './strava-webhook.model';

export type WebhookRequest = {
  httpMethod: string;
  path: string;
  queryStringParameters: Record<string, string> | null;
  body: string;
};

export type WebhookResponse = {
  statusCode: number;
  headers?: Record<string, string>;
  body?: string;
};

const hash = (value: string): Buffer => createHash('sha256').update(value).digest();

// Hashing gives both values the same length, which timingSafeEqual requires
const isSameSecret = (received: string, expected: string): boolean => timingSafeEqual(hash(received), hash(expected));

const parseJson = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

export class StravaWebhookService {
  private readonly queue: SyncQueueService;

  constructor(private readonly config: WebhookConfig) {
    this.queue = new SyncQueueService(config);
  }

  async handle(request: WebhookRequest): Promise<WebhookResponse> {
    if (!isSameSecret(request.path.replace(/^\/|\/$/g, ''), this.config.pathSecret)) {
      return { statusCode: 404 };
    }

    switch (request.httpMethod) {
      case 'GET':
        return this.validateSubscription(request);
      case 'POST':
        return this.receiveEvent(request);
      default:
        return { statusCode: 405 };
    }
  }

  private validateSubscription(request: WebhookRequest): WebhookResponse {
    const validation = StravaSubscriptionValidation.safeParse(request.queryStringParameters);

    if (!validation.success || !isSameSecret(validation.data['hub.verify_token'], this.config.verifyToken)) {
      return { statusCode: 403 };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 'hub.challenge': validation.data['hub.challenge'] }),
    };
  }

  private async receiveEvent(request: WebhookRequest): Promise<WebhookResponse> {
    const event = StravaWebhookEvent.safeParse(parseJson(request.body));

    if (!event.success) {
      return { statusCode: 400 };
    }

    if (!this.isActivityCreation(event.data)) {
      return { statusCode: 200 };
    }

    try {
      await this.queue.publish({ activityId: String(event.data.object_id) });
    } catch (error) {
      console.error(`Activity ${event.data.object_id} not queued`, error);

      return { statusCode: 500 };
    }

    return { statusCode: 200 };
  }

  private isActivityCreation(event: StravaWebhookEvent): boolean {
    return (
      event.object_type === 'activity' && event.aspect_type === 'create' && event.owner_id === this.config.athleteId
    );
  }
}
