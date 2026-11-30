type CachedLink = { url: string; expiresAt: number };
export type MediaLinkCache = Record<string, CachedLink>;

/** Retry missing media without replacing links that are still valid. */
export async function resolveStableMediaLinks(
  paths: string[],
  cache: MediaLinkCache,
  fetchLinks: (paths: string[]) => Promise<Record<string, string>>,
  now = Date.now(),
): Promise<Record<string, string>> {
  const pending = paths.filter((path) => !cache[path] || (cache[path]?.expiresAt ?? 0) <= now);
  const chunks: string[][] = [];
  for (let i = 0; i < pending.length; i += 60) chunks.push(pending.slice(i, i + 60));
  const results = await Promise.all(chunks.map((chunk) => fetchLinks(chunk).catch(() => ({}))));
  for (const links of results) {
    for (const [path, url] of Object.entries(links)) {
      if (url) cache[path] = { url, expiresAt: now + 30 * 60_000 };
    }
  }
  return Object.fromEntries(paths.flatMap((path) => {
    const link = cache[path];
    return link && link.expiresAt > now ? [[path, link.url]] : [];
  }));
}