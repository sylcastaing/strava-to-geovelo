import { z } from 'zod';

export const SyncMessage = z.object({
  activityId: z.string().regex(/^\d+$/),
});
export type SyncMessage = z.infer<typeof SyncMessage>;
