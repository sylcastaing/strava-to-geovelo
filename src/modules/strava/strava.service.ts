import { Config } from '../../config';
import { fetchJson } from '../../http';
import { buildGPX, StravaBuilder } from 'gpx-builder';
import { GpxData } from '../geovelo/geovelo.model';
import {
  StravaActivity,
  StravaActivityDetails,
  StravaStream,
  StravaStreams,
  StreamType,
  streamTypes,
} from './strava.model';
import { StravaAuthentificationService } from './strava-authentification.service';

export class StravaService {
  private readonly authService: StravaAuthentificationService;

  constructor(config: Config) {
    this.authService = new StravaAuthentificationService(config);
  }

  async getActivity(id: string): Promise<StravaActivityDetails> {
    return fetchJson({
      operation: 'StravaService.getActivity',
      url: `https://www.strava.com/api/v3/activities/${id}`,
      init: { headers: await this.authService.getAuthorizationHeaders() },
      schema: StravaActivityDetails,
    });
  }

  async getActivityGpx(activity: StravaActivity): Promise<GpxData | null> {
    const streams = await this.getActivityStream(activity);
    const latlngStream = streams.find(stream => stream.type === 'latlng');

    if (!latlngStream?.data.length) {
      return null;
    }

    return {
      name: activity.name,
      content: this.createGpxFromStream(activity, streams, latlngStream.data),
    };
  }

  private async getActivityStream(activity: StravaActivity): Promise<StravaStream[]> {
    return fetchJson({
      operation: 'StravaService.getActivityStream',
      url: `https://www.strava.com/api/v3/activities/${activity.id}/streams?keys=${streamTypes.join(',')}`,
      init: { headers: await this.authService.getAuthorizationHeaders() },
      schema: StravaStreams,
    });
  }

  private createGpxFromStream(activity: StravaActivity, streams: StravaStream[], latlngs: [number, number][]): string {
    const { Point, Track, Metadata, Segment } = StravaBuilder.MODELS;

    const gpxData = new StravaBuilder();

    const startTime = new Date(activity.start_date);

    gpxData.setMetadata(new Metadata({ time: startTime }));

    const getNumericStream = (field: Exclude<StreamType, 'latlng'>): number[] | undefined => {
      const stream = streams.find(item => item.type === field);

      if (!stream || stream.type === 'latlng') {
        return undefined;
      }

      return stream.data;
    };

    const times = getNumericStream('time');
    const altitude = getNumericStream('altitude');
    const heartrate = getNumericStream('heartrate');
    const cadence = getNumericStream('cadence');
    const watts = getNumericStream('watts');
    const temp = getNumericStream('temp');

    const points = latlngs.map(([lat, lng], index) => {
      const time = times?.[index] ?? 0;

      return new Point(lat, lng, {
        ele: altitude?.[index],
        time: new Date(startTime.getTime() + time * 1000),
        hr: heartrate?.[index],
        cad: cadence?.[index],
        power: watts?.[index],
        atemp: temp?.[index],
      });
    });

    gpxData.setTracks([new Track([new Segment(points)], { name: activity.name, type: 'cycling' })]);

    return buildGPX(gpxData.toObject());
  }
}
