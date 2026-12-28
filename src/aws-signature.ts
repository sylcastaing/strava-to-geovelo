import aws4 from 'aws4';
import { z } from 'zod';

const Aws4Headers = z.record(z.string(), z.union([z.string(), z.number(), z.array(z.string()), z.undefined()]));

export type AwsCredentials = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export type SignRequestOptions = {
  service: 's3' | 'sqs';
  credentials: AwsCredentials;
  method: 'GET' | 'POST' | 'PUT';
  url: string;
  payload?: { body: string; contentType: string };
};

export const signRequest = ({ service, credentials, method, url, payload }: SignRequestOptions): Headers => {
  const { host, pathname, search } = new URL(url);
  const signedRequest = aws4.sign(
    {
      service,
      region: credentials.region,
      method,
      host,
      path: `${pathname}${search}`,
      // The payload hash is part of the signature
      ...(payload && { body: payload.body, headers: { 'Content-Type': payload.contentType } }),
    },
    {
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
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
};
