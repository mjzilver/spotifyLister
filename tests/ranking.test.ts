import { describe, expect, it } from "vitest";
import { getVisibleAlbums, rankAlbumsFromTopTracks } from "../src/ranking";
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

  describe("getVisibleAlbums", () => {
    it("compacts the chart after a removal and fills the next available rank", () => {
      const albums = rankAlbumsFromTopTracks(
        Array.from({ length: 11 }, (_, index) => track(`album-${index + 1}`)),
      );

      expect(getVisibleAlbums(albums, ["album-3"], 3).map(({ id }) => id)).toEqual([
        "album-1",
        "album-2",
        "album-4",
        "album-5",
        "album-6",
        "album-7",
        "album-8",
        "album-9",
        "album-10",
      ]);
    });

    it("keeps removed entries hidden when the grid size changes", () => {
      const albums = rankAlbumsFromTopTracks(
        Array.from({ length: 26 }, (_, index) => track(`album-${index + 1}`)),
      );

      expect(getVisibleAlbums(albums, ["album-2"], 5)).toHaveLength(25);
      expect(getVisibleAlbums(albums, ["album-2"], 5)[24]?.id).toBe("album-26");
    });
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
