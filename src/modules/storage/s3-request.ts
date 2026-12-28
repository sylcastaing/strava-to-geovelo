import { signRequest } from '../../aws-signature';
import { Config } from '../../config';
import { HttpRequest } from '../../http';

export type S3RequestOptions = {
  operation: string;
  path: string;
} & ({ method: 'GET' } | { method: 'PUT'; body: string });

export const createS3Request = (storage: Config['storage'], options: S3RequestOptions): HttpRequest => {
  const { operation, method, path } = options;
  const url = `${storage.endpoint}${path}`;
  const body = options.method === 'PUT' ? options.body : undefined;
  const headers = signRequest({
    service: 's3',
    credentials: storage,
    method,
    url,
    payload: body === undefined ? undefined : { body, contentType: 'application/json' },
  });

  return { operation, url, init: { method, headers, body } };
};
