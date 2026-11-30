import { describe, expect, it, vi } from "vitest";
import { collectSpotifyPages } from "../src/spotify-pagination";

describe("collectSpotifyPages", () => {
  it("collects items from every page", async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({
        items: ["first", "second"],
        next: "https://api.spotify.com/v1/me/top/tracks?offset=2",
      })
      .mockResolvedValueOnce({ items: ["third"], next: null });

    await expect(
      collectSpotifyPages("https://api.spotify.com/v1/me/top/tracks?limit=2", fetchPage),
    ).resolves.toEqual(["first", "second", "third"]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("rejects pagination URLs outside Spotify's API origin", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      items: ["first"],
      next: "https://example.com/collect",
    });

    await expect(
      collectSpotifyPages("https://api.spotify.com/v1/me/top/tracks", fetchPage),
    ).rejects.toThrow("unexpected pagination URL");
  });

  it("stops if Spotify repeats a pagination URL", async () => {
    const repeatedUrl = "https://api.spotify.com/v1/me/top/tracks";
    const fetchPage = vi.fn().mockResolvedValue({ items: ["first"], next: repeatedUrl });

    await expect(collectSpotifyPages(repeatedUrl, fetchPage)).rejects.toThrow(
      "repeated pagination URL",
    );
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
