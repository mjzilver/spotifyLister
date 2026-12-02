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
      collectSpotifyPages(
        "https://api.spotify.com/v1/me/top/tracks?limit=2",
        fetchPage,
      ),
    ).resolves.toEqual(["first", "second", "third"]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("rejects pagination URLs outside Spotify's API origin", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      items: ["first"],
      next: "https://example.com/collect",
    });

    await expect(
      collectSpotifyPages(
        "https://api.spotify.com/v1/me/top/tracks",
        fetchPage,
      ),
    ).rejects.toThrow("unexpected pagination URL");
  });

  it("stops if Spotify repeats a pagination URL", async () => {
    const repeatedUrl = "https://api.spotify.com/v1/me/top/tracks";
    const fetchPage = vi
      .fn()
      .mockResolvedValue({ items: ["first"], next: repeatedUrl });

    await expect(collectSpotifyPages(repeatedUrl, fetchPage)).rejects.toThrow(
      "repeated pagination URL",
    );
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("uses a fallback cursor to fetch older pages when Spotify omits next", async () => {
    const fetchPage = vi.fn(async (url: string) => {
      const before = new URL(url).searchParams.get("before");
      return before
        ? { items: [50], next: null }
        : {
            items: Array.from({ length: 50 }, (_, index) => index),
            next: null,
          };
    });

    await expect(
      collectSpotifyPages(
        "https://api.spotify.com/v1/me/player/recently-played?after=100",
        fetchPage,
        (page, currentUrl) => {
          if (page.items.length < 50) return null;
          const nextUrl = new URL(currentUrl);
          nextUrl.searchParams.delete("after");
          nextUrl.searchParams.set("before", String(page.items.at(-1)));
          return nextUrl.toString();
        },
      ),
    ).resolves.toHaveLength(51);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls[1]?.[0]).toContain("before=49");
  });

  it("allows a cursor policy to stop before Spotify's next page", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      items: ["outside-period"],
      next: "https://api.spotify.com/v1/me/player/recently-played?before=50",
    });

    await expect(
      collectSpotifyPages(
        "https://api.spotify.com/v1/me/player/recently-played?before=100",
        fetchPage,
        () => null,
      ),
    ).resolves.toEqual(["outside-period"]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
