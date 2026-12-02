import { beforeEach, describe, expect, it } from "vitest";
import {
  clearListeningCache,
  readListeningCache,
  writeListeningCache,
  type ListeningCacheStore,
} from "../src/listening-cache";
import type { RawListeningData } from "../src/listening-cache";

class MemoryCache implements ListeningCacheStore {
  private readonly items = new Map<string, unknown>();

  async get(key: string): Promise<unknown> {
    return this.items.get(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.items.set(key, value);
  }

  async deleteMany(keys: string[]): Promise<void> {
    keys.forEach((key) => this.items.delete(key));
  }
}

const cache = new MemoryCache();
const track = {
  id: "track-1",
  name: "Test Track",
  artists: [{ name: "Test Artist" }],
  album: {
    id: "album-1",
    name: "Test Album",
    artists: [{ name: "Test Artist" }],
    images: [],
  },
};
const rawData: RawListeningData = {
  recentPlays: [{ played_at: "2026-11-30T12:00:00Z", track }],
  topTracks: [track],
};

describe("listening cache", () => {
  beforeEach(async () =>
    cache.deleteMany([
      "listening-cache:v3:user-a:month",
      "listening-cache:v3:user-a:week",
      "listening-cache:v3:user-b:month",
    ]),
  );

  it("caches raw data separately by account and period", async () => {
    await writeListeningCache("user-a", "month", rawData, cache, 1000);
    await writeListeningCache(
      "user-a",
      "week",
      { ...rawData, topTracks: null },
      cache,
      1000,
    );
    await writeListeningCache(
      "user-b",
      "month",
      { recentPlays: [], topTracks: [] },
      cache,
      1000,
    );

    await expect(
      readListeningCache("user-a", "month", cache, 2000),
    ).resolves.toEqual(rawData);
    await expect(
      readListeningCache("user-a", "week", cache, 2000),
    ).resolves.toEqual({
      ...rawData,
      topTracks: null,
    });
    await expect(
      readListeningCache("user-b", "month", cache, 2000),
    ).resolves.toEqual({
      recentPlays: [],
      topTracks: [],
    });
    await expect(
      readListeningCache("user-b", "week", cache, 2000),
    ).resolves.toBeNull();
  });

  it("expires raw data after 24 hours", async () => {
    await writeListeningCache("user-a", "month", rawData, cache, 1000);

    await expect(
      readListeningCache(
        "user-a",
        "month",
        cache,
        1000 + 24 * 60 * 60 * 1000 - 1,
      ),
    ).resolves.toEqual(rawData);
    await expect(
      readListeningCache("user-a", "month", cache, 1000 + 24 * 60 * 60 * 1000),
    ).resolves.toBeNull();
  });

  it("clears every period for the selected account", async () => {
    await writeListeningCache("user-a", "month", rawData, cache);
    await writeListeningCache("user-a", "week", rawData, cache);
    await writeListeningCache("user-b", "month", rawData, cache);

    await clearListeningCache("user-a", cache);

    await expect(
      readListeningCache("user-a", "month", cache),
    ).resolves.toBeNull();
    await expect(
      readListeningCache("user-a", "week", cache),
    ).resolves.toBeNull();
    await expect(readListeningCache("user-b", "month", cache)).resolves.toEqual(
      rawData,
    );
  });
});
