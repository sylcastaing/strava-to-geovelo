import url from 'node:url';
import { type serveHandler } from '@scaleway/serverless-functions';
import { StrautomatorService } from './modules/strautomator/strautomator.service';
import { SyncMessage } from './modules/queue/sync-queue.model';
import { StravaWebhookService } from './modules/strava-webhook/strava-webhook.service';
import { parseConfig, parseWebhookConfig } from './config';
import { SyncService } from './sync.service';

type ServerHandler = Parameters<typeof serveHandler>[0];
type Event = Parameters<ServerHandler>[0];

export async function handler(event: Event) {
  if (event.httpMethod === 'POST') {
    const config = parseConfig();

    const syncService = new SyncService(config);
    const strautomatorService = new StrautomatorService();

    const stravaActivity = strautomatorService.parseWebhookPayload(event.body);

    await syncService.syncActivity(stravaActivity);

    return {
      statusCode: 204,
    };
  }

  return {
    statusCode: 405,
  };
}

export async function webhookHandler(event: Event) {
  return new StravaWebhookService(parseWebhookConfig()).handle(event);
}

export async function syncHandler(event: Event) {
  try {
    const { activityId } = SyncMessage.parse(JSON.parse(event.body));

    await new SyncService(parseConfig()).syncActivityFromId(activityId);

    return { statusCode: 204 };
  } catch (error) {
    console.error('Sync failed', error);

    // Any status >= 300 makes the queue trigger retry the message
    return { statusCode: 500 };
  }
}

const localHandlers: Record<string, ServerHandler> = { handler, webhookHandler, syncHandler };

if ('file://' + __filename === url.pathToFileURL(process.argv[1]).href) {
  import('@scaleway/serverless-functions').then(scw_fnc_node => {
    scw_fnc_node.serveHandler(localHandlers[process.env['LOCAL_HANDLER'] ?? 'handler'], 8080);
  });
}
