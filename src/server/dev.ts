import { serve } from '@hono/node-server';
import { createAscendApiApp } from './app';
import { getServerEnv } from './env';

const env = getServerEnv();
const port = Number(process.env.PORT ?? 3001);
const app = createAscendApiApp();

serve(
  {
    fetch: app.fetch,
    port,
    hostname: '127.0.0.1',
  },
  (info) => {
    console.info(
      `[ASCEND API] Listening on http://127.0.0.1:${info.port} (dbConfigured=${env.isDatabaseConfigured})`
    );
  }
);
