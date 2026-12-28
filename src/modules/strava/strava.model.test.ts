import { describe, expect, it } from 'vitest';
import { isOutdoorRide, StravaActivityDetails } from './strava.model';

const createActivity = (overrides: Partial<StravaActivityDetails> = {}): StravaActivityDetails => ({
  id: '1',
  name: 'Cycling',
  start_date: '2025-07-02T12:18:10.000Z',
  sport_type: 'Ride',
  trainer: false,
  ...overrides,
});

describe('StravaActivityDetails', () => {
  it('should default trainer to false', () => {
    // Arrange
    const activity = { ...createActivity(), trainer: undefined };

    // Act
    const result = StravaActivityDetails.parse(activity);

    // Assert
    expect(result.trainer).toBe(false);
  });
});

describe('isOutdoorRide', () => {
  it.each(['Ride', 'GravelRide', 'MountainBikeRide', 'EBikeRide', 'EMountainBikeRide'])(
    'should accept %s',
    sport_type => {
      // Arrange
      const activity = createActivity({ sport_type });

      // Act
      const result = isOutdoorRide(activity);

      // Assert
      expect(result).toBe(true);
    },
  );

  it.each(['VirtualRide', 'Handcycle', 'Velomobile', 'Run', 'SomeNewSport'])('should reject %s', sport_type => {
    // Arrange
    const activity = createActivity({ sport_type });

    // Act
    const result = isOutdoorRide(activity);

    // Assert
    expect(result).toBe(false);
  });

  it('should reject a ride on a trainer', () => {
    // Arrange
    const activity = createActivity({ trainer: true });

    // Act
    const result = isOutdoorRide(activity);

    // Assert
    expect(result).toBe(false);
  });
});
