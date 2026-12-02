import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAlbumCache,
  readAlbumCache,
  writeAlbumCache,
} from "../src/album-cache";
import type { AlbumRanking } from "../src/types";

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

const storage = new MemoryStorage();
const album: AlbumRanking = {
  id: "album-1",
  name: "Test Album",
  artists: ["Test Artist"],
  imageUrl: null,
  count: 3,
  tieBreaker: 0,
};

describe("album cache", () => {
  beforeEach(() => storage.clear());

  it("caches separately by account and listening period", () => {
    writeAlbumCache("user-a", "month", [album], storage, 1000);
    writeAlbumCache("user-a", "week", [], storage, 1000);
    writeAlbumCache("user-b", "month", [], storage, 1000);

    expect(readAlbumCache("user-a", "month", storage, 2000)).toEqual([album]);
    expect(readAlbumCache("user-a", "week", storage, 2000)).toEqual([]);
    expect(readAlbumCache("user-b", "month", storage, 2000)).toEqual([]);
    expect(readAlbumCache("user-b", "week", storage, 2000)).toBeNull();
  });

  it("expires cached albums after 24 hours", () => {
    writeAlbumCache("user-a", "month", [album], storage, 1000);

    expect(
      readAlbumCache(
        "user-a",
        "month",
        storage,
        1000 + 24 * 60 * 60 * 1000 - 1,
      ),
    ).toEqual([album]);
    expect(
      readAlbumCache("user-a", "month", storage, 1000 + 24 * 60 * 60 * 1000),
    ).toBeNull();
  });

  it("clears every period for the selected account", () => {
    writeAlbumCache("user-a", "month", [album], storage);
    writeAlbumCache("user-a", "week", [album], storage);
    writeAlbumCache("user-b", "month", [album], storage);

    clearAlbumCache("user-a", storage);

    expect(readAlbumCache("user-a", "month", storage)).toBeNull();
    expect(readAlbumCache("user-a", "week", storage)).toBeNull();
    expect(readAlbumCache("user-b", "month", storage)).toEqual([album]);
  });
});
