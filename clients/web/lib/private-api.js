import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';

export async function privateRead(path) {
  const name = 'blindside_' + process.env.BLINDSIDE_ENV;
  const token = (await cookies()).get(name)?.value;
  const login = /^sessions\/[a-f\d-]{36}$/i.test(path) ? '/login?next=' + encodeURIComponent('/app/' + path) : '/login';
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
