import type { AlbumRanking, SpotifyAlbum, SpotifyTopTrack } from "./types";

export function albumKey(album: SpotifyAlbum): string {
  return album.id || `${album.name}-${album.artists.map((artist) => artist.name).join(",")}`;
}

export function rankAlbumsFromTopTracks(tracks: SpotifyTopTrack[]): AlbumRanking[] {
  const albums = new Map<
    string,
    { album: SpotifyAlbum; count: number; firstRank: number }
  >();

  tracks.forEach(({ album }, index) => {
    const key = albumKey(album);
    const existing = albums.get(key);
    if (existing) existing.count += 1;
    else albums.set(key, { album, count: 1, firstRank: index });
  });

  return [...albums.values()]
    .map(({ album, count, firstRank }) => ({
      id: albumKey(album),
      name: album.name,
      artists: album.artists.map(({ name }) => name),
      imageUrl: album.images[0]?.url ?? null,
      count,
      tieBreaker: firstRank,
    }))
    .sort((left, right) => right.count - left.count || left.tieBreaker - right.tieBreaker);
}

export function getVisibleAlbums(
  albums: AlbumRanking[],
  removedIds: string[],
  columns: 3 | 5,
): AlbumRanking[] {
  const removed = new Set(removedIds);
  return albums.filter((album) => !removed.has(album.id)).slice(0, columns * columns);
}
