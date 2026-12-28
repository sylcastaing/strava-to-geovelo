import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { GeoveloService } from './geovelo.service';
import { configMock } from '../../../tests/mocks/config.mock';
import { GpxData } from './geovelo.model';

const fetchMock = vi.fn<typeof fetch>();

describe('GeoveloService', () => {
  let service: GeoveloService;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    service = new GeoveloService(configMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('pushGpx', () => {
    it('should successfully push a gpx file', async () => {
      // Arrange
      const data: GpxData = {
        name: 'test',
        content: '<test>test</test>',
      };

      fetchMock
        .mockResolvedValueOnce(
          new Response(null, {
            status: 200,
            headers: { authorization: 'test-token' },
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 200 }));

      // Act
      await service.pushGpx(data);

      // Assert
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const [authenticationUrl, authenticationInit] = fetchMock.mock.calls[0];
      const authenticationHeaders = new Headers(authenticationInit?.headers);

      expect(authenticationUrl).toBe('https://backend.geovelo.fr/api/v1/authentication/geovelo');
      expect(authenticationInit?.method).toBe('POST');
      expect(authenticationHeaders.get('Api-key')).toBe('test-api-key');
      expect(authenticationHeaders.get('Authentication')).toBe('test-auth');
      expect(authenticationHeaders.get('Source')).toBe('test-source');

      const [pushUrl, pushInit] = fetchMock.mock.calls[1];
      const pushHeaders = new Headers(pushInit?.headers);
      const formData = z.instanceof(FormData).parse(pushInit?.body);
      const gpx = z.instanceof(Blob).parse(formData.get('gpx'));

      expect(pushUrl).toBe('https://backend.geovelo.fr/api/v2/user_trace_from_gpx');
      expect(pushInit?.method).toBe('POST');
      expect(pushHeaders.get('Api-key')).toBe('test-api-key');
      expect(pushHeaders.get('Authorization')).toBe('test-token');
      expect(pushHeaders.get('Source')).toBe('test-source');
      expect(formData.get('title')).toBe('test');
      expect(await gpx.text()).toBe('<test>test</test>');
    });

    it('should allow a longer timeout for the upload', async () => {
      // Arrange
      const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
      fetchMock
        .mockResolvedValueOnce(new Response(null, { status: 200, headers: { authorization: 'test-token' } }))
        .mockResolvedValueOnce(new Response(null, { status: 200 }));

      // Act
      await service.pushGpx({ name: 'test', content: '<test>test</test>' });

      // Assert
      expect(timeoutSpy).toHaveBeenLastCalledWith(60_000);
      timeoutSpy.mockRestore();
    });

    it('should reject an authentication response without an access token', async () => {
      // Arrange
      const data: GpxData = {
        name: 'test',
        content: '<test>test</test>',
      };
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

      // Act
      const push = service.pushGpx(data);

      // Assert
      await expect(push).rejects.toThrow(/\[GeoveloService\.authenticate\] POST .*invalid header "authorization"/);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
