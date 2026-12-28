import { z } from 'zod';

export type HttpRequest = {
  operation: string;
  url: string;
  init: RequestInit;
  timeoutMs?: number;
};

export type FetchJsonOptions<T> = HttpRequest & {
  schema: z.ZodType<T>;
};

export type FetchHeaderOptions<T> = HttpRequest & {
  header: string;
  schema: z.ZodType<T>;
};

type ResponseReader = {
  source: string;
  read: (response: Response) => Promise<unknown>;
};

type ParseResponseOptions<T> = {
  request: HttpRequest;
  response: Response;
  schema: z.ZodType<T>;
  reader: ResponseReader;
};

type CreateErrorOptions = {
  request: HttpRequest;
  details: string;
  cause?: unknown;
};

const DEFAULT_TIMEOUT_MS = 30_000;

const jsonResponseReader: ResponseReader = {
  source: 'JSON body',
  read: current => current.json(),
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
};

const formatZodError = (error: z.ZodError): string =>
  error.issues.map(issue => `${issue.path.map(String).join('.') || '<root>'}: ${issue.message}`).join('; ');

const createError = ({ request, details, cause }: CreateErrorOptions): Error =>
  new Error(`[${request.operation}] ${request.init.method ?? 'GET'} ${request.url} ${details}`, { cause });

const fetchResponse = async (request: HttpRequest): Promise<Response> => {
  let response: Response;

  try {
    response = await fetch(request.url, {
      ...request.init,
      signal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    throw createError({ request, details: `network error: ${getErrorMessage(error)}`, cause: error });
  }

  if (!response.ok) {
    // The body can time out or break too, the status must still be reported
    const body = (await response.text().catch(() => '')).slice(0, 500);
    const status = `${response.status} ${response.statusText}`.trim();

    throw createError({ request, details: `HTTP ${status}${body ? `: ${body}` : ''}` });
  }

  return response;
};

const parseResponse = async <T>({ request, response, schema, reader }: ParseResponseOptions<T>): Promise<T> => {
  try {
    return schema.parse(await reader.read(response));
  } catch (error) {
    const details = error instanceof z.ZodError ? formatZodError(error) : getErrorMessage(error);

    throw createError({ request, details: `invalid ${reader.source}: ${details}`, cause: error });
  }
};

export const fetchJson = async <T>(options: FetchJsonOptions<T>): Promise<T> => {
  const response = await fetchResponse(options);

  return parseResponse({
    request: options,
    response,
    schema: options.schema,
    reader: jsonResponseReader,
  });
};

export const fetchHeader = async <T>(options: FetchHeaderOptions<T>): Promise<T> => {
  const response = await fetchResponse(options);

  return parseResponse({
    request: options,
    response,
    schema: options.schema,
    reader: {
      source: `header "${options.header}"`,
      read: async current => current.headers.get(options.header),
    },
  });
};

export const fetchEmpty = async (request: HttpRequest): Promise<void> => {
  await fetchResponse(request);
};
