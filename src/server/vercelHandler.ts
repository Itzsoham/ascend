import type { IncomingMessage, ServerResponse } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { getApiApp } from './app';

const requestListener = getRequestListener(getApiApp().fetch);

/**
 * Vercel Node.js serverless function entrypoint bundled into `api/index.js`
 * so all TypeScript relative imports and `@/*` aliases resolve cleanly under Node ESM.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await requestListener(req, res);
}
