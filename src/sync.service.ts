import { Config } from './config';
import { StravaService } from './modules/strava/strava.service';
import { GeoveloService } from './modules/geovelo/geovelo.service';
import { SyncedActivityStorageService } from './modules/storage/synced-activity-storage.service';
import { isOutdoorRide, StravaActivity } from './modules/strava/strava.model';

export class SyncService {
  private readonly stravaService: StravaService;
  private readonly geoveloService: GeoveloService;
  private readonly syncedActivityStorage: SyncedActivityStorageService;

  constructor(config: Config) {
    this.stravaService = new StravaService(config);
    this.geoveloService = new GeoveloService(config);
    this.syncedActivityStorage = new SyncedActivityStorageService(config);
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
    if (await this.syncedActivityStorage.isSynced(activity.id)) {
      console.log(`Activity ${activity.id} skipped: already synced`);
      return;
    }

    const gpx = await this.stravaService.getActivityGpx(activity);

    if (!gpx) {
      console.log(`Activity ${activity.id} skipped: no GPS data`);
      return;
    }

    await this.geoveloService.pushGpx(gpx);

    try {
      await this.syncedActivityStorage.markAsSynced(activity.id);
    } catch (error) {
      // The ride is already on Geovelo: failing here would trigger a retry and create a duplicate
      console.error(`Activity ${activity.id} synced but not marked as such`, error);
    }
  }
}
