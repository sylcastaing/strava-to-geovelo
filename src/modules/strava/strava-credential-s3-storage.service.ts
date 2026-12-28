import { fetchEmpty, fetchJson } from '../../http';
import { createS3Request } from '../storage/s3-request';
import { StravaCredentialStorageService } from './strava-credential-storage.service';
import { StravaCredentials } from './strava.model';

export class StravaCredentialS3StorageService extends StravaCredentialStorageService {
  async getCredentials(): Promise<StravaCredentials> {
    return fetchJson({
      ...createS3Request(this.config.storage, {
        operation: 'StravaCredentialS3StorageService.getCredentials',
        method: 'GET',
        path: this.config.storage.credentialPath,
      }),
      schema: StravaCredentials,
    });
  }

  async saveCredentials(credentials: StravaCredentials): Promise<void> {
    await fetchEmpty(
      createS3Request(this.config.storage, {
        operation: 'StravaCredentialS3StorageService.saveCredentials',
        method: 'PUT',
        path: this.config.storage.credentialPath,
        body: JSON.stringify(this.validateCredentials(credentials)),
      }),
    );
  }
}
