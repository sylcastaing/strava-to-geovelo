import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fetchEmpty, fetchHeader, fetchJson, HttpRequest } from './http';
import { jsonResponse } from '../tests/mocks/http.mock';

const fetchMock = vi.fn<typeof fetch>();
const request: HttpRequest = {
  operation: 'StravaService.getActivity',
  url: 'https://www.strava.com/api/v3/activities/1',
  init: { method: 'GET' },
};

describe('HTTP helpers', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should parse and validate a JSON response', async () => {
    // Arrange
    fetchMock.mockResolvedValue(jsonResponse({ id: 1, name: 'Cycling' }));

    // Act
    const result = await fetchJson({ ...request, schema: z.object({ id: z.coerce.string(), name: z.string() }) });

    // Assert
    expect(result).toEqual({ id: '1', name: 'Cycling' });
  });

  it('should expose the request context and body on HTTP errors', async () => {
    // Arrange
    fetchMock.mockResolvedValue(
      new Response('{"message":"Expired token"}', { status: 401, statusText: 'Unauthorized' }),
    );

    // Act
    const result = fetchJson({ ...request, schema: z.object({}) });

    // Assert
    await expect(result).rejects.toThrow(
      '[StravaService.getActivity] GET https://www.strava.com/api/v3/activities/1 HTTP 401 Unauthorized: {"message":"Expired token"}',
    );
  });

  it('should expose the request context on network errors', async () => {
    // Arrange
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    // Act
    const result = fetchEmpty(request);

    // Assert
    await expect(result).rejects.toThrow(
      '[StravaService.getActivity] GET https://www.strava.com/api/v3/activities/1 network error: fetch failed',
    );
  });

  it('should expose the request context on invalid JSON', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response('{invalid', { status: 200 }));

    // Act
    const result = fetchJson({ ...request, schema: z.object({}) });

    // Assert
    await expect(result).rejects.toThrow(/\[StravaService\.getActivity\].*invalid JSON body:/);
  });

  it('should list invalid fields on validation errors', async () => {
    // Arrange
    fetchMock.mockResolvedValue(jsonResponse({ name: 123 }));

    // Act
    const result = fetchJson({ ...request, schema: z.object({ name: z.string(), access_token: z.string() }) });

    // Assert
    await expect(result).rejects.toThrow(/invalid JSON body:.*name.*access_token/);
  });

  it('should identify a missing header', async () => {
    // Arrange
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    // Act
    const result = fetchHeader({ ...request, header: 'authorization', schema: z.string().min(1) });

    // Assert
    await expect(result).rejects.toThrow(/invalid header "authorization": <root>/);
  });
});
