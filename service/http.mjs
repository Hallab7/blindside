import { RequestProblem } from '../src/contracts.mjs';

export async function readBody(request, limit, errorCode) {
  const chunks = [];
  let size = 0;
  if (Number(request.headers['content-length']) > limit) {
    request.resume();
    throw new RequestProblem(errorCode, 413);
  }
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      request.resume();
      throw new RequestProblem(errorCode, 413);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

export async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new RequestProblem('invalid_request', 415);
  }
  const bytes = await readBody(request, 1024 * 1024, 'invalid_request');
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new RequestProblem('invalid_request', 400);
  }
}
