import { z } from 'zod';

export const StravaCredentials = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_at: z.number(),
});
export type StravaCredentials = z.infer<typeof StravaCredentials>;

export const StravaActivity = z.object({
  id: z.coerce.string().min(1),
  name: z.string().min(1),
  start_date: z.string().min(1),
});
export type StravaActivity = z.infer<typeof StravaActivity>;

export const StravaActivityDetails = StravaActivity.extend({
  // Not an enum: Strava regularly adds sport types, an unknown one must be skipped, not rejected
  sport_type: z.string(),
  trainer: z.boolean().default(false),
});
export type StravaActivityDetails = z.infer<typeof StravaActivityDetails>;

const outdoorRideSportTypes = new Set(['Ride', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide']);

export const isOutdoorRide = (activity: StravaActivityDetails): boolean =>
  outdoorRideSportTypes.has(activity.sport_type) && !activity.trainer;

export const streamTypes = ['latlng', 'time', 'altitude', 'heartrate', 'cadence', 'watts', 'temp'] as const;
export type StreamType = (typeof streamTypes)[number];

const numericStream = (type: Exclude<StreamType, 'latlng'>) =>
  z.object({
    type: z.literal(type),
    data: z.array(z.number()),
  });

export const StravaStream = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('latlng'),
    data: z.array(z.tuple([z.number(), z.number()])),
  }),
  numericStream('time'),
  numericStream('altitude'),
  numericStream('heartrate'),
  numericStream('cadence'),
  numericStream('watts'),
  numericStream('temp'),
]);
export type StravaStream = z.infer<typeof StravaStream>;

const isRequestedStream = ({ type }: { type: string }): boolean => (streamTypes as readonly string[]).includes(type);

// Strava also returns streams that were not requested (e.g. distance), they must be ignored, not rejected
export const StravaStreams = z
  .array(z.looseObject({ type: z.string() }))
  .transform(streams => streams.filter(isRequestedStream))
  .pipe(z.array(StravaStream));
