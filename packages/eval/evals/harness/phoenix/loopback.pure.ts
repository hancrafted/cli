/** Phoenix runs on this address only: the spans hold prompts and user emails. */
export const PHOENIX_URL = 'http://127.0.0.1:6006';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function assertLoopback(url: string): string {
  const host = URL.canParse(url) ? new URL(url).hostname : undefined;
  if (host === undefined || !LOOPBACK_HOSTS.has(host)) {
    throw new Error(`${url} is not a loopback address; Phoenix stays on 127.0.0.1`);
  }
  return url;
}
