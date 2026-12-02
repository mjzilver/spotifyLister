export interface SpotifyPage<T> {
  items: T[];
  next: string | null;
}

export async function collectSpotifyPages<T>(
  firstUrl: string,
  fetchPage: (url: string) => Promise<SpotifyPage<T>>,
  getNextUrl?: (
    page: SpotifyPage<T>,
    currentUrl: string,
    spotifyNextUrl: string | null,
  ) => string | null,
): Promise<T[]> {
  const items: T[] = [];
  const visited = new Set<string>();
  let nextUrl: string | null = firstUrl;

  while (nextUrl) {
    const url: URL = new URL(nextUrl);
    if (url.origin !== "https://api.spotify.com") {
      throw new Error("Spotify returned an unexpected pagination URL.");
    }

    const pageUrl: string = url.toString();
    if (visited.has(pageUrl)) {
      throw new Error("Spotify returned a repeated pagination URL.");
    }
    visited.add(pageUrl);

    const page = await fetchPage(pageUrl);
    items.push(...page.items);
    const spotifyNextUrl = page.next
      ? new URL(page.next, pageUrl).toString()
      : null;
    nextUrl = getNextUrl
      ? getNextUrl(page, pageUrl, spotifyNextUrl)
      : spotifyNextUrl;
  }

  return items;
}
