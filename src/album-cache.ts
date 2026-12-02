import type { AlbumRanking } from "./types";

const CACHE_PREFIX = "topify:album-cache:v1";
const CACHE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export type CachedPeriod = "month" | "week";

interface CachedAlbums {
  savedAt: number;
  albums: AlbumRanking[];
}

function cacheKey(userKey: string, period: CachedPeriod): string {
  return `${CACHE_PREFIX}:${userKey}:${period}`;
}

function isAlbumRanking(value: unknown): value is AlbumRanking {
  if (!value || typeof value !== "object") return false;
  const album = value as Partial<AlbumRanking>;
  return (
    typeof album.id === "string" &&
    typeof album.name === "string" &&
    Array.isArray(album.artists) &&
    album.artists.every((artist) => typeof artist === "string") &&
    (typeof album.imageUrl === "string" || album.imageUrl === null) &&
    typeof album.count === "number" &&
    typeof album.tieBreaker === "number"
  );
}

export function readAlbumCache(
  userKey: string,
  period: CachedPeriod,
  storage: Storage = localStorage,
  now = Date.now(),
): AlbumRanking[] | null {
  const key = cacheKey(userKey, period);
  const saved = storage.getItem(key);
  if (saved === null) return null;

  let cache: unknown;
  try {
    cache = JSON.parse(saved);
  } catch {
    storage.removeItem(key);
    throw new Error(
      "The saved album cache is invalid. Refresh to reload your albums.",
    );
  }

  if (!cache || typeof cache !== "object") {
    storage.removeItem(key);
    throw new Error(
      "The saved album cache is invalid. Refresh to reload your albums.",
    );
  }

  const record = cache as Partial<CachedAlbums>;
  if (
    typeof record.savedAt !== "number" ||
    !Array.isArray(record.albums) ||
    !record.albums.every(isAlbumRanking)
  ) {
    storage.removeItem(key);
    throw new Error(
      "The saved album cache is invalid. Refresh to reload your albums.",
    );
  }

  if (now - record.savedAt >= CACHE_LIFETIME_MS || record.savedAt > now) {
    storage.removeItem(key);
    return null;
  }

  return record.albums;
}

export function writeAlbumCache(
  userKey: string,
  period: CachedPeriod,
  albums: AlbumRanking[],
  storage: Storage = localStorage,
  now = Date.now(),
): void {
  storage.setItem(
    cacheKey(userKey, period),
    JSON.stringify({ savedAt: now, albums }),
  );
}

export function clearAlbumCache(
  userKey: string,
  storage: Storage = localStorage,
): void {
  storage.removeItem(cacheKey(userKey, "month"));
  storage.removeItem(cacheKey(userKey, "week"));
}
