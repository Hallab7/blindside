const pages = new Set([
  '/join', '/notebook', '/notebook/account', '/notebook/contributions', '/notebook/library', '/notebook/practice',
  '/notebook/preparation', '/notebook/schedule', '/notebook/studio', '/notebook/teams',
]);
const detail = /^\/notebook\/(?:sessions|studio)\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function loginDestination(path) {
  if (typeof path === 'string') path = path.replace(/^\/app(?=\/|$)/, '/notebook');
  return typeof path === 'string' && (pages.has(path) || detail.test(path)) ? path : '/notebook';
}
