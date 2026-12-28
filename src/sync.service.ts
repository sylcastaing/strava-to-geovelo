import { Config } from './config';
import { StravaService } from './modules/strava/strava.service';
import { GeoveloService } from './modules/geovelo/geovelo.service';
import { isOutdoorRide, StravaActivity } from './modules/strava/strava.model';

export class SyncService {
  private readonly stravaService: StravaService;
  private readonly geoveloService: GeoveloService;

  constructor(config: Config) {
    this.stravaService = new StravaService(config);
    this.geoveloService = new GeoveloService(config);
  }

  async syncActivityFromId(id: string) {
    const activity = await this.stravaService.getActivity(id);

    if (!isOutdoorRide(activity)) {
      console.log(`Activity ${id} skipped: not an outdoor ride (${activity.sport_type}, trainer: ${activity.trainer})`);
      return;
    }

    await this.syncActivity(activity);
  }

  async syncActivity(activity: StravaActivity) {
    const gpx = await this.stravaService.getActivityGpx(activity);

    if (!gpx) {
      console.log(`Activity ${activity.id} skipped: no GPS data`);
      return;
    }

    await this.geoveloService.pushGpx(gpx);
  }
}
