import { z } from 'zod';

export const StravaSubscriptionValidation = z.object({
  'hub.mode': z.literal('subscribe'),
  'hub.verify_token': z.string(),
  'hub.challenge': z.string().min(1),
});

export const StravaWebhookEvent = z.object({
  object_type: z.string(),
  aspect_type: z.string(),
  object_id: z.number().int().positive(),
  owner_id: z.number().int().positive(),
});
export type StravaWebhookEvent = z.infer<typeof StravaWebhookEvent>;
