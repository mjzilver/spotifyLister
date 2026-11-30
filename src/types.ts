export interface SpotifyArtist {
  name: string;
}

export interface SpotifyImage {
  url: string;
  height?: number | null;
  width?: number | null;
}

export interface SpotifyAlbum {
  id: string;
  name: string;
  artists: SpotifyArtist[];
  images: SpotifyImage[];
}

export interface SpotifyTopTrack {
  album: SpotifyAlbum;
}

export interface SpotifyRecentPlay {
  played_at: string;
  track: {
    album: SpotifyAlbum;
  };
}

export interface AlbumRanking {
  id: string;
  name: string;
  artists: string[];
  imageUrl: string | null;
  count: number;
  tieBreaker: number;
}
