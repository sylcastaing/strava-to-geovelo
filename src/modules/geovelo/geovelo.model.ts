import { z } from 'zod';

export interface GpxData {
  name: string;
  content: string;
}

export const GeoveloAccessToken = z.string().min(1).brand('GeoveloAccessToken');
