import { z } from 'zod';

export const config = z.object({
  strava: z.object({
    clientId: z.string(),
    clientSecret: z.string(),
  }),
  geovelo: z.object({
    authentification: z.string(),
    apiKey: z.string(),
    source: z.string(),
  }),
  storage: z.object({
    endpoint: z.url(),
    region: z.string(),
    accessKeyId: z.string(),
    secretAccessKey: z.string(),
    credentialPath: z.string(),
  }),
});
export type Config = z.infer<typeof config>;

export function parseConfig(): Config {
  return config.parse({
    strava: {
      clientId: process.env['STRAVA_CLIENT_ID'],
      clientSecret: process.env['STRAVA_CLIENT_SECRET'],
    },
    geovelo: {
      authentification: process.env['GEOVELO_AUTHENTIFICATION'],
      apiKey: process.env['GEOVELO_API_KEY'],
      source: process.env['GEOVELO_SOURCE'],
    },
    storage: {
      endpoint: process.env['STORAGE_ENDPOINT'],
      region: process.env['STORAGE_REGION'],
      accessKeyId: process.env['STORAGE_ACCESS_KEY_ID'],
      secretAccessKey: process.env['STORAGE_SECRET_ACCESS_KEY'],
      credentialPath: process.env['STORAGE_CREDENTIAL_PATH'],
    },
  });
}

export const webhookConfig = z.object({
  // A minimum length prevents an empty secret from opening the endpoint to everyone
  pathSecret: z.string().min(32),
  verifyToken: z.string().min(32),
  athleteId: z.coerce.number().int().positive(),
  queue: z.object({
    url: z.url(),
    region: z.string().min(1),
    accessKeyId: z.string().min(1),
    secretAccessKey: z.string().min(1),
  }),
});
export type WebhookConfig = z.infer<typeof webhookConfig>;

// Kept apart from parseConfig: the public function must not need the Strava, Geovelo and storage secrets
export function parseWebhookConfig(): WebhookConfig {
  return webhookConfig.parse({
    pathSecret: process.env['WEBHOOK_PATH_SECRET'],
    verifyToken: process.env['WEBHOOK_VERIFY_TOKEN'],
    athleteId: process.env['STRAVA_ATHLETE_ID'],
    queue: {
      url: process.env['QUEUE_URL'],
      region: process.env['QUEUE_REGION'],
      accessKeyId: process.env['QUEUE_ACCESS_KEY_ID'],
      secretAccessKey: process.env['QUEUE_SECRET_ACCESS_KEY'],
    },
  });
}
