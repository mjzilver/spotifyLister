import type {
  AlbumRanking,
  PlayedTrack,
  SpotifyAlbum,
  SpotifyTrack,
} from "./types";

export function albumKey(album: SpotifyAlbum): string {
  return (
    album.id ||
    `${album.name}-${album.artists.map((artist) => artist.name).join(",")}`
  );
}

function rankAlbums(tracks: { album: SpotifyAlbum }[]): AlbumRanking[] {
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
    .sort(
      (left, right) =>
        right.count - left.count || left.tieBreaker - right.tieBreaker,
    );
}

export function rankAlbumsFromTopTracks(
  tracks: { album: SpotifyAlbum }[],
): AlbumRanking[] {
  return rankAlbums(tracks);
}

export function rankAlbumsByPlays(tracks: SpotifyTrack[]): AlbumRanking[] {
  return rankAlbums(tracks);
}

function trackKey(track: SpotifyTrack): string {
  return (
    track.id ||
    `${track.name}-${track.artists.map(({ name }) => name).join(",")}-${albumKey(track.album)}`
  );
}

export function rankTracksByPlays(
  plays: SpotifyTrack[],
  listedTracks: SpotifyTrack[] = plays,
): PlayedTrack[] {
  const playCounts = new Map<string, number>();
  for (const track of plays) {
    const key = trackKey(track);
    playCounts.set(key, (playCounts.get(key) ?? 0) + 1);
  }

  const grouped = new Map<string, PlayedTrack>();
  listedTracks.forEach((track, index) => {
    const key = trackKey(track);
    if (!grouped.has(key)) {
      grouped.set(key, {
        ...track,
        count: playCounts.get(key) ?? null,
        tieBreaker: index,
      });
    }
  });

  return [...grouped.values()].sort(
    (left, right) =>
      (right.count ?? -1) - (left.count ?? -1) ||
      left.tieBreaker - right.tieBreaker,
  );
}

export function getVisibleAlbums(
  albums: AlbumRanking[],
  removedIds: string[],
  columns: 3 | 5,
): AlbumRanking[] {
  const removed = new Set(removedIds);
  return albums
    .filter((album) => !removed.has(album.id))
    .slice(0, columns * columns);
}

export function swapAlbums(
  albums: AlbumRanking[],
  firstId: string,
  secondId: string,
): AlbumRanking[] {
  const firstIndex = albums.findIndex((album) => album.id === firstId);
  const secondIndex = albums.findIndex((album) => album.id === secondId);
  if (firstIndex < 0 || secondIndex < 0 || firstIndex === secondIndex) {
    return albums;
  }

  const reordered = [...albums];
  const firstAlbum = reordered[firstIndex];
  const secondAlbum = reordered[secondIndex];
  if (!firstAlbum || !secondAlbum) return albums;

  reordered[firstIndex] = secondAlbum;
  reordered[secondIndex] = firstAlbum;
  return reordered;
}
