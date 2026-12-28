import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { environment } from '../../service/environment.mjs';
import { openEnvironment } from '../../service/bootstrap.mjs';
import { applicationApi } from '../../service/api.mjs';

const config = environment();
if (config.profile !== 'verification' || process.env.GITHUB_ACTIONS !== 'true') throw new Error('Requires an isolated CI verification environment.');
const secret = (await readFile('clients/apple/UITests/VerificationKey.txt', 'utf8')).trim();
if (!/^[a-f0-9]{48}$/.test(secret)) throw new Error('Missing the per-run verification mailbox key.');
const pool = await openEnvironment(config);
const messages = new Map();
const api = applicationApi({
  config, pool, origin:'http://127.0.0.1:4311',
  deliver: async ({email,code}) => {
    if (!/^apple-[a-f0-9-]{36}@example\.test$/.test(email)) throw new Error('Only generated UI test accounts are accepted.');
    messages.set(email,code);
  },
});
createServer(api).listen(4311,'127.0.0.1');
createServer((req,res) => {
  const address = req.url.slice('/code/'.length);
  if (req.method !== 'GET' || !req.url.startsWith('/code/') || req.headers.authorization !== 'Bearer ' + secret || !messages.has(address)) {
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});
  res.end(messages.get(address));
  messages.delete(address);
}).listen(4312,'127.0.0.1');
