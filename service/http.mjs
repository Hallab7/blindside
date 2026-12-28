import { createServer } from 'node:http';
import { RequestProblem } from '../src/contracts.mjs';
import { createSession } from './sessions.mjs';

export async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new RequestProblem('invalid_request', 415);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new RequestProblem('invalid_request', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestProblem('invalid_request', 400);
  }
}

export function sessionServer({ pool, authenticate }) {
  return createServer(async (request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(value));
    };
    try {
      if (request.method !== 'POST' || request.url !== '/v1/sessions')
        throw new RequestProblem('unavailable', 404);
      const principal = await authenticate(request);
      if (!principal) throw new RequestProblem('unauthenticated', 401);
      const { status, receipt } = await createSession(pool, principal, await readJson(request));
      send(status, receipt);
    } catch (error) {
      if (error instanceof RequestProblem) send(error.status, { code: error.code });
      else send(503, { code: 'unavailable' });
    }
  });
}
