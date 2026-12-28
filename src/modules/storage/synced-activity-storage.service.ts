import { Config } from '../../config';
import { fetchEmpty, fetchExists } from '../../http';
import { createS3Request } from './s3-request';

export class SyncedActivityStorageService {
  constructor(private readonly config: Config) {}

  async isSynced(activityId: string): Promise<boolean> {
    return fetchExists(
      createS3Request(this.config.storage, {
        operation: 'SyncedActivityStorageService.isSynced',
        method: 'GET',
        path: this.getMarkerPath(activityId),
      }),
    );
  }

  async markAsSynced(activityId: string): Promise<void> {
    await fetchEmpty(
      createS3Request(this.config.storage, {
        operation: 'SyncedActivityStorageService.markAsSynced',
        method: 'PUT',
        path: this.getMarkerPath(activityId),
        body: JSON.stringify({ syncedAt: new Date().toISOString() }),
      }),
    );
  }

  private getMarkerPath(activityId: string): string {
    return `/synced/${encodeURIComponent(activityId)}`;
  }
}
