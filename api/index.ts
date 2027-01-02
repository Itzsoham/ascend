import type { IncomingMessage, ServerResponse } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { getApiApp } from '../src/server/app';

const requestListener = getRequestListener(getApiApp().fetch);

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await requestListener(req, res);
}
