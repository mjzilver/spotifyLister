export function getSpotifyRedirectUri(baseUrl: string, origin: string): string {
  return new URL(baseUrl, origin).toString();
}
