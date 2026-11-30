import { describe, expect, it } from "vitest";
import { rankAlbumsFromTopTracks } from "../src/ranking";
import type { SpotifyTopTrack } from "../src/types";

function track(albumId: string, albumName = albumId): SpotifyTopTrack {
  return {
    album: {
      id: albumId,
      name: albumName,
      artists: [{ name: "Artist" }],
      images: [{ url: `https://images.example/${albumId}.jpg` }],
    },
  };
}

describe("rankAlbumsFromTopTracks", () => {
  it("groups tracks by album and ranks albums by their number of top tracks", () => {
    const result = rankAlbumsFromTopTracks([
      track("album-a", "Album A"),
      track("album-b", "Album B"),
      track("album-a", "Album A"),
      track("album-c", "Album C"),
      track("album-b", "Album B"),
      track("album-a", "Album A"),
    ]);

    expect(result.map(({ name, count }) => [name, count])).toEqual([
      ["Album A", 3],
      ["Album B", 2],
      ["Album C", 1],
    ]);
  });

  it("keeps the original top-track order to break ties", () => {
    const result = rankAlbumsFromTopTracks([track("album-a"), track("album-b")]);

    expect(result.map(({ id }) => id)).toEqual(["album-a", "album-b"]);
  });

  it("provides safe defaults when an album has no image", () => {
    const album = track("album-a").album;
    album.images = [];

    expect(rankAlbumsFromTopTracks([{ album }])[0]?.imageUrl).toBeNull();
  });
});
