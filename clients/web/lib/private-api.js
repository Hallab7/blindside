import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';

import { loginDestination } from './login-destination';

export function readForPage(destination) {
  return path => privateRead(path, destination);
}

export async function privateRead(path, destination = '/notebook') {
  const name = 'blindside_' + process.env.BLINDSIDE_ENV;
  const token = (await cookies()).get(name)?.value;
  const next = loginDestination(destination);
  const login = next === '/notebook' ? '/login' : '/login?next=' + encodeURIComponent(next);
  if (!token) redirect(login);
  const response = await fetch('http://127.0.0.1:' + process.env.BLINDSIDE_PORT + '/v1/' + path, {
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token },
  });
  if (response.status === 401) redirect(login);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('The session service is unavailable.');
  return response.json();
}
