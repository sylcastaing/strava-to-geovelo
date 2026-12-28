import aws4 from 'aws4';
import { z } from 'zod';
import { Config } from '../../config';
import { HttpRequest } from '../../http';

const Aws4Headers = z.record(z.string(), z.union([z.string(), z.number(), z.array(z.string()), z.undefined()]));

export type S3RequestOptions = {
  operation: string;
  path: string;
} & ({ method: 'GET' } | { method: 'PUT'; body: string });

export const createS3Request = (storage: Config['storage'], options: S3RequestOptions): HttpRequest => {
  const { operation, method, path } = options;
  const body = options.method === 'PUT' ? options.body : undefined;
  const signedRequest = aws4.sign(
    {
      service: 's3',
      region: storage.region,
      method,
      host: new URL(storage.endpoint).host,
      path,
      // The payload hash is part of the signature
      ...(body !== undefined && { body, headers: { 'Content-Type': 'application/json' } }),
    },
    {
      accessKeyId: storage.accessKeyId,
      secretAccessKey: storage.secretAccessKey,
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

  return { operation, url: `${storage.endpoint}${path}`, init: { method, headers, body } };
};
