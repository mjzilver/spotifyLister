import { describe, expect, it } from "vitest";
import {
  getVisibleAlbums,
  rankAlbumsByPlays,
  rankAlbumsFromTopTracks,
  rankTracksByPlays,
  swapAlbums,
} from "../src/ranking";
import type { SpotifyTrack } from "../src/types";

function track(albumId: string, albumName = albumId): SpotifyTrack {
  return {
    id: `${albumId}-track`,
    name: `${albumName} track`,
    artists: [{ name: "Artist" }],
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

  describe("rankTracksByPlays", () => {
    it("groups repeated plays by track and ranks by play count", () => {
      const result = rankTracksByPlays([
        track("album-a", "Album A"),
        track("album-b", "Album B"),
        track("album-a", "Album A"),
        track("album-a", "Album A"),
      ]);

      expect(result.map(({ name, count }) => [name, count])).toEqual([
        ["Album A track", 3],
        ["Album B track", 1],
      ]);
    });

    it("marks listed tracks outside recent play history as unknown", () => {
      const result = rankTracksByPlays(
        [track("album-a", "Album A"), track("album-a", "Album A")],
        [track("album-b", "Album B"), track("album-a", "Album A")],
      );

      expect(result.map(({ name, count }) => [name, count])).toEqual([
        ["Album A track", 2],
        ["Album B track", null],
      ]);
    });
  });

  describe("rankAlbumsByPlays", () => {
    it("counts every play per album and sorts by play count", () => {
      const result = rankAlbumsByPlays([
        track("album-a", "Album A"),
        track("album-b", "Album B"),
        track("album-a", "Album A"),
        track("album-a", "Album A"),
      ]);

      expect(result.map(({ name, count }) => [name, count])).toEqual([
        ["Album A", 3],
        ["Album B", 1],
      ]);
    });
  });

  describe("getVisibleAlbums", () => {
    it("compacts the chart after a removal and fills the next available rank", () => {
      const albums = rankAlbumsFromTopTracks(
        Array.from({ length: 11 }, (_, index) => track(`album-${index + 1}`)),
      );

      expect(
        getVisibleAlbums(albums, ["album-3"], 3).map(({ id }) => id),
      ).toEqual([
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

  describe("swapAlbums", () => {
    it("swaps the positions of two albums without changing the others", () => {
      const albums = rankAlbumsFromTopTracks(
        ["album-a", "album-b", "album-c"].map((id) => track(id)),
      );

      expect(
        swapAlbums(albums, "album-a", "album-c").map(({ id }) => id),
      ).toEqual(["album-c", "album-b", "album-a"]);
    });

    it("leaves the album order unchanged when either album is missing", () => {
      const albums = rankAlbumsFromTopTracks([
        track("album-a"),
        track("album-b"),
      ]);

      expect(swapAlbums(albums, "album-a", "missing")).toBe(albums);
    });
  });

  it("keeps the original top-track order to break ties", () => {
    const result = rankAlbumsFromTopTracks([
      track("album-a"),
      track("album-b"),
    ]);

    expect(result.map(({ id }) => id)).toEqual(["album-a", "album-b"]);
  });

  it("provides safe defaults when an album has no image", () => {
    const album = track("album-a").album;
    album.images = [];

    expect(rankAlbumsFromTopTracks([{ album }])[0]?.imageUrl).toBeNull();
  });
});
