import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StravaService } from './strava.service';
import { configMock } from '../../../tests/mocks/config.mock';
import { jsonResponse } from '../../../tests/mocks/http.mock';
import { StravaActivity, StravaActivityDetails, StravaStream } from './strava.model';

const fetchMock = vi.fn<typeof fetch>();

vi.mock('./strava-authentification.service.ts', () => ({
  StravaAuthentificationService: vi.fn(function () {
    return {
      getAuthorizationHeaders: vi.fn().mockResolvedValue(new Headers({ Authorization: 'Bearer token' })),
    };
  }),
}));

describe('StravaService', () => {
  let service: StravaService;

  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);

    service = new StravaService(configMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('getActivity', () => {
    it('should successfully retrieve an activity', async () => {
      // Arrange
      const activity: StravaActivityDetails = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
        sport_type: 'Ride',
        trainer: false,
      };
      fetchMock.mockResolvedValueOnce(jsonResponse(activity));

      // Act
      const result = await service.getActivity('1');

      // Assert
      expect(result).toEqual(activity);
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith('https://www.strava.com/api/v3/activities/1', {
        headers: expect.any(Headers),
        signal: expect.any(AbortSignal),
      });

      const [, init] = fetchMock.mock.calls[0];
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer token');
    });

    it('should reject an invalid activity', async () => {
      // Arrange
      fetchMock.mockResolvedValueOnce(jsonResponse({ id: '1' }));

      // Act
      const activity = service.getActivity('1');

      // Assert
      await expect(activity).rejects.toThrow(/\[StravaService\.getActivity\] GET .*invalid JSON body:.*name/);
    });
  });

  describe('getActivityGpx', () => {
    it('should successfully retrieve an activity gpx', async () => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      const streams: StravaStream[] = [
        {
          type: 'latlng',
          data: [
            [1, 2],
            [3, 4],
          ],
        },
      ];
      fetchMock.mockResolvedValueOnce(jsonResponse(streams));

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result?.name).toBe('Cycling');
      expect(result?.content).toContain('<time>2025-07-02T12:18:10.000Z</time>');
      expect(result?.content).toContain('<name>Cycling</name>');
      expect(result?.content).toContain('<type>cycling</type>');
      expect(result?.content).toContain('<trkpt lat="1" lon="2">');
      expect(result?.content).toContain('<trkpt lat="3" lon="4">');
      expect(result?.content).not.toContain('<ele>');
      expect(result?.content).not.toContain('<extensions>');
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        'https://www.strava.com/api/v3/activities/1/streams?keys=latlng,time,altitude,heartrate,cadence,watts,temp',
        { headers: expect.any(Headers), signal: expect.any(AbortSignal) },
      );

      const [, init] = fetchMock.mock.calls[0];
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer token');
    });

    it('should work with all stream types', async () => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      const streams: StravaStream[] = [
        {
          type: 'latlng',
          data: [
            [1, 2],
            [3, 4],
          ],
        },
        { type: 'time', data: [1, 2] },
        { type: 'altitude', data: [0, 20] },
        { type: 'heartrate', data: [0, 140] },
        { type: 'cadence', data: [0, 80] },
        { type: 'watts', data: [0, 200] },
        { type: 'temp', data: [0, 22] },
      ];
      fetchMock.mockResolvedValueOnce(jsonResponse(streams));

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result?.content).toContain('<ele>0</ele>');
      expect(result?.content).toContain('<ele>20</ele>');
      expect(result?.content).toContain('<time>2025-07-02T12:18:11.000Z</time>');
      expect(result?.content).toContain('<time>2025-07-02T12:18:12.000Z</time>');
      expect(result?.content).toContain('<gpxtpx:hr>0</gpxtpx:hr>');
      expect(result?.content).toContain('<gpxtpx:hr>140</gpxtpx:hr>');
      expect(result?.content).toContain('<gpxtpx:cad>0</gpxtpx:cad>');
      expect(result?.content).toContain('<gpxtpx:cad>80</gpxtpx:cad>');
      expect(result?.content).toContain('<gpxtpx:atemp>0</gpxtpx:atemp>');
      expect(result?.content).toContain('<gpxtpx:atemp>22</gpxtpx:atemp>');
      expect(result?.content).toContain('<power>0</power>');
      expect(result?.content).toContain('<power>200</power>');
      expect(result?.content).toContain('<cadence>0</cadence>');
      expect(result?.content).toContain('<cadence>80</cadence>');
    });

    it.each<{ label: string; streams: StravaStream[] }>([
      { label: 'missing', streams: [{ type: 'time', data: [1, 2] }] },
      { label: 'empty', streams: [{ type: 'latlng', data: [] }] },
    ])('should return null when latlng is $label', async ({ streams }) => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      fetchMock.mockResolvedValueOnce(jsonResponse(streams));

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result).toBeNull();
    });

    it('should ignore stream types that were not requested', async () => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      fetchMock.mockResolvedValueOnce(
        jsonResponse([
          { type: 'distance', data: [0, 12.5] },
          {
            type: 'latlng',
            data: [
              [48.1, 2.1],
              [48.2, 2.2],
            ],
          },
        ]),
      );

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result?.content).toContain('lat="48.1"');
    });

    it('should reject invalid stream data', async () => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      fetchMock.mockResolvedValueOnce(jsonResponse([{ type: 'latlng', data: [[1]] }]));

      // Act
      const gpx = service.getActivityGpx(activity);

      // Assert
      await expect(gpx).rejects.toThrow(/\[StravaService\.getActivityStream\] GET .*invalid JSON body:/);
    });
  });
});
