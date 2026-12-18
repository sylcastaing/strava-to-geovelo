import { beforeEach, describe, expect, vi } from 'vitest';
import { StravaService } from './strava.service';
import { configMock } from '../../../tests/mocks/config.mock';
import axios, { AxiosHeaders } from 'axios';
import { StravaActivity, StravaStream } from './strava.model';

vi.mock('axios', async importOriginal => {
  const axios = await importOriginal<any>();

  return {
    ...axios,
    default: {
      ...axios.default,
      get: vi.fn(),
    },
  };
});

vi.mock('./strava-authentification.service.ts', () => ({
  StravaAuthentificationService: vi.fn(function () {
    return {
      getAuthorizationHeaders: vi.fn().mockResolvedValue(AxiosHeaders.from({ Authorization: `Bearer token` })),
    };
  }),
}));

describe('StravaService', () => {
  let service: StravaService;

  beforeEach(() => {
    vi.clearAllMocks();

    service = new StravaService(configMock);
  });

  describe('getActivity', () => {
    it('should successfully retrieve an activity', async () => {
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };

      vi.mocked(axios.get).mockResolvedValueOnce({ data: activity });

      const result = await service.getActivity('1');

      expect(result).toEqual(activity);
      expect(axios.get).toHaveBeenCalledExactlyOnceWith('https://www.strava.com/api/v3/activities/1', {
        headers: expect.objectContaining({
          Authorization: 'Bearer token',
        }),
      });
    });
  });

  describe('getActivityGpx', async () => {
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

      vi.mocked(axios.get).mockResolvedValueOnce({ data: streams });

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result.name).toBe('Cycling');
      expect(result.content).toContain('<time>2025-07-02T12:18:10.000Z</time>');
      expect(result.content).toContain('<name>Cycling</name>');
      expect(result.content).toContain('<type>cycling</type>');
      expect(result.content).toContain('<trkpt lat="1" lon="2">');
      expect(result.content).toContain('<trkpt lat="3" lon="4">');
      expect(result.content).not.toContain('<ele>');
      expect(result.content).not.toContain('<extensions>');

      expect(axios.get).toHaveBeenCalledExactlyOnceWith(
        'https://www.strava.com/api/v3/activities/1/streams?keys=latlng,time,altitude,heartrate,cadence,watts,temp',
        {
          headers: expect.objectContaining({
            Authorization: 'Bearer token',
          }),
        },
      );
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

      vi.mocked(axios.get).mockResolvedValueOnce({ data: streams });

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result.content).toContain('<ele>0</ele>');
      expect(result.content).toContain('<ele>20</ele>');
      expect(result.content).toContain('<time>2025-07-02T12:18:11.000Z</time>');
      expect(result.content).toContain('<time>2025-07-02T12:18:12.000Z</time>');
      expect(result.content).toContain('<gpxtpx:hr>0</gpxtpx:hr>');
      expect(result.content).toContain('<gpxtpx:hr>140</gpxtpx:hr>');
      expect(result.content).toContain('<gpxtpx:cad>0</gpxtpx:cad>');
      expect(result.content).toContain('<gpxtpx:cad>80</gpxtpx:cad>');
      expect(result.content).toContain('<gpxtpx:atemp>0</gpxtpx:atemp>');
      expect(result.content).toContain('<gpxtpx:atemp>22</gpxtpx:atemp>');
      expect(result.content).toContain('<power>0</power>');
      expect(result.content).toContain('<power>200</power>');
      expect(result.content).toContain('<cadence>0</cadence>');
      expect(result.content).toContain('<cadence>80</cadence>');
    });

    it('should generate metadata without a track when latlng is missing', async () => {
      // Arrange
      const activity: StravaActivity = {
        id: '1',
        name: 'Cycling',
        start_date: '2025-07-02T12:18:10.000Z',
      };
      const streams: StravaStream[] = [{ type: 'time', data: [1, 2] }];

      vi.mocked(axios.get).mockResolvedValueOnce({ data: streams });

      // Act
      const result = await service.getActivityGpx(activity);

      // Assert
      expect(result.name).toBe('Cycling');
      expect(result.content).toContain('<metadata>');
      expect(result.content).toContain('<time>2025-07-02T12:18:10.000Z</time>');
      expect(result.content).not.toContain('<trk>');
      expect(result.content).not.toContain('<trkpt');
    });
  });
});
