import type { CreateSession, Receipt } from './contracts.ts';

export type SubmitResult =
  | { state: 'accepted'; receipt: Receipt }
  | { state: 'pending'; command: CreateSession; reason: string };

// The caller retains its original draft until a matching receipt arrives.
export async function submitSession(
  command: CreateSession,
  endpoint: URL,
  accessToken: string,
  transport: typeof fetch = fetch,
): Promise<SubmitResult> {
  const pending = (reason: string): SubmitResult => ({ state: 'pending', command, reason });
  try {
    const response = await transport(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
      body: JSON.stringify(command),
      redirect: 'error',
      cache: 'no-store',
    });
    const value = await response.json();
    if (response.status !== 200 && response.status !== 201) {
      return pending(typeof value?.code === 'string' ? value.code : 'unavailable');
    }
    if (value?.schemaVersion !== 1 || value.operationId !== command.operationId ||
        typeof value.sessionId !== 'string' || !value.sessionId.length ||
        !Number.isSafeInteger(value.revision) || value.revision < 1 ||
        typeof value.changeCursor !== 'string' || !value.changeCursor.length) {
      return pending('invalid_receipt');
    }
    return { state: 'accepted', receipt: value };
  } catch {
    return pending('unavailable');
  }
}
