import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { resetLoginThrottle } from '../server/services/auth.js';
import { Store } from '../server/store.js';

export function makeEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmc-test-'));
  const store = new Store(dir);
  const app = createApp(store);
  const agent = request.agent(app);
  resetLoginThrottle();
  const api = {
    get: (url: string) => agent.get('/api' + url),
    post: (url: string, body?: unknown) => agent.post('/api' + url).set('x-mmc-client', '1').send(body as object),
    put: (url: string, body?: unknown) => agent.put('/api' + url).set('x-mmc-client', '1').send(body as object),
    del: (url: string) => agent.delete('/api' + url).set('x-mmc-client', '1'),
  };
  return {
    dir,
    store,
    app,
    agent,
    api,
    cleanup: () => {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export async function setup(env: ReturnType<typeof makeEnv>, cash = 0, opening_date = '2026-01-01') {
  const r = await env.api.post('/auth/setup', { display_name: 'Test', password: 'secret123', cash_opening_balance: cash, opening_date });
  if (r.status !== 200) throw new Error('setup failed ' + JSON.stringify(r.body));
  const accounts = (await env.api.get('/accounts')).body;
  const cats = (await env.api.get('/categories')).body as { id: number; name: string }[];
  const cat = (name: string) => cats.find((c) => c.name === name)!.id;
  return { cashId: accounts[0].id as number, cat };
}
