import { z } from 'zod';
import { fetchEmpty, fetchJson } from '../../http';
import { StravaCredentialStorageService } from './strava-credential-storage.service';
import { StravaCredentials } from './strava.model';
import aws4 from 'aws4';

const Aws4Headers = z.record(z.string(), z.union([z.string(), z.number(), z.array(z.string()), z.undefined()]));

export class StravaCredentialS3StorageService extends StravaCredentialStorageService {
  async getCredentials(): Promise<StravaCredentials> {
    return fetchJson({
      operation: 'StravaCredentialS3StorageService.getCredentials',
      url: `${this.config.storage.endpoint}${this.config.storage.credentialPath}`,
      init: { headers: this.getBucketHeaders('GET') },
      schema: StravaCredentials,
    });
  }

  async saveCredentials(credentials: StravaCredentials): Promise<void> {
    const headers = this.getBucketHeaders('PUT');
    headers.set('Content-Type', 'application/json');

    await fetchEmpty({
      operation: 'StravaCredentialS3StorageService.saveCredentials',
      url: `${this.config.storage.endpoint}${this.config.storage.credentialPath}`,
      init: {
        method: 'PUT',
        headers,
        body: JSON.stringify(this.validateCredentials(credentials)),
      },
    });
  }

  private getBucketHeaders(method: 'GET' | 'PUT'): Headers {
    const signedRequest = aws4.sign(
      {
        service: 's3',
        region: this.config.storage.region,
        method,
        host: new URL(this.config.storage.endpoint).host,
        path: this.config.storage.credentialPath,
      },
      {
        accessKeyId: this.config.storage.accessKeyId,
        secretAccessKey: this.config.storage.secretAccessKey,
      },
    );
    const signedHeaders = Aws4Headers.parse(signedRequest.headers ?? {});
    const headers = new Headers();

    for (const [name, value] of Object.entries(signedHeaders)) {
      if (value === undefined) {
        continue;
      }

      headers.set(name, Array.isArray(value) ? value.join(', ') : String(value));
    }

    return headers;
  }
}
