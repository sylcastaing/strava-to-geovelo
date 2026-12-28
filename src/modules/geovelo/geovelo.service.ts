import { Config } from '../../config';
import { fetchEmpty, fetchHeader } from '../../http';
import { GeoveloAccessToken, GpxData } from './geovelo.model';

export class GeoveloService {
  private accessToken: string | null = null;

  constructor(private readonly config: Config) {}

  async pushGpx(gpx: GpxData): Promise<void> {
    await this.authenticate();

    const formData = new FormData();

    formData.append('gpx', new Blob([gpx.content]), `${gpx.name}.gpx`);
    formData.append('title', gpx.name);

    await fetchEmpty({
      operation: 'GeoveloService.pushGpx',
      url: 'https://backend.geovelo.fr/api/v2/user_trace_from_gpx',
      init: {
        method: 'POST',
        headers: this.getGeoveloHeaders(),
        body: formData,
      },
      // Aborting an upload that Geovelo still processes would create a duplicate on retry
      timeoutMs: 60_000,
    });
  }

  getAuthentication(login: string, password: string): string {
    const data = `${login};${password}`;
    const buff = Buffer.from(data);

    return buff.toString('base64');
  }

  private async authenticate(): Promise<void> {
    const headers = this.getGeoveloHeaders();

    // see getAuthentication for authentication creation
    headers.set('Authentication', this.config.geovelo.authentification);

    this.accessToken = await fetchHeader({
      operation: 'GeoveloService.authenticate',
      url: 'https://backend.geovelo.fr/api/v1/authentication/geovelo',
      init: { method: 'POST', headers },
      header: 'authorization',
      schema: GeoveloAccessToken,
    });
  }

  private getGeoveloHeaders(): Headers {
    const headers = new Headers({
      'Api-key': this.config.geovelo.apiKey,
      Source: this.config.geovelo.source,
    });

    if (this.accessToken) {
      headers.set('Authorization', this.accessToken);
    }

    return headers;
  }
}
