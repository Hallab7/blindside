const pages = new Set([
  '/join', '/app', '/app/account', '/app/contributions', '/app/library', '/app/practice',
  '/app/preparation', '/app/schedule', '/app/studio', '/app/teams',
]);
const detail = /^\/app\/(?:sessions|studio)\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function loginDestination(path) {
  return typeof path === 'string' && (pages.has(path) || detail.test(path)) ? path : '/app';
}
