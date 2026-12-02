import type { SpotifyRecentPlay, SpotifyTrack } from "./types";
import type { Period } from "./view";

const DATABASE_NAME = "spotify-topify";
const DATABASE_VERSION = 1;
const STORE_NAME = "listening-data";
const CACHE_PREFIX = "listening-cache:v3";
const CACHE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export interface RawListeningData {
  recentPlays: SpotifyRecentPlay[];
  topTracks: SpotifyTrack[] | null;
}

interface CachedListeningData extends RawListeningData {
  savedAt: number;
}

export interface ListeningCacheStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  deleteMany(keys: string[]): Promise<void>;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function cacheKey(userKey: string, period: Period): string {
  return `${CACHE_PREFIX}:${userKey}:${period}`;
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new Error("IndexedDB is unavailable; listening data cannot be cached."),
    );
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        databasePromise = null;
      };
      resolve(request.result);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(
        new Error("Could not open the listening data cache.", {
          cause: request.error,
        }),
      );
    };
  });
  return databasePromise;
}

const indexedDbStore: ListeningCacheStore = {
  async get(key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).get(key);
      let value: unknown;
      request.onsuccess = () => {
        value = request.result;
      };
      transaction.oncomplete = () => resolve(value);
      transaction.onerror = () =>
        reject(
          new Error("Could not read the listening data cache.", {
            cause: transaction.error,
          }),
        );
      transaction.onabort = () =>
        reject(
          new Error("Could not read the listening data cache.", {
            cause: transaction.error,
          }),
        );
    });
  },
  async set(key, value) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          new Error("Could not save listening data to the cache.", {
            cause: transaction.error,
          }),
        );
      transaction.onabort = () =>
        reject(
          new Error("Could not save listening data to the cache.", {
            cause: transaction.error,
          }),
        );
    });
  },
  async deleteMany(keys) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      keys.forEach((key) => store.delete(key));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          new Error("Could not clear the listening data cache.", {
            cause: transaction.error,
          }),
        );
      transaction.onabort = () =>
        reject(
          new Error("Could not clear the listening data cache.", {
            cause: transaction.error,
          }),
        );
    });
  },
};

function isArtist(value: unknown): value is { name: string } {
  return (
    value !== null &&
    typeof value === "object" &&
    "name" in value &&
    typeof value.name === "string"
  );
}

function isAlbum(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const album = value as SpotifyTrack["album"];
  return (
    typeof album.id === "string" &&
    typeof album.name === "string" &&
    Array.isArray(album.artists) &&
    album.artists.every(isArtist) &&
    Array.isArray(album.images) &&
    album.images.every(
      (image) =>
        Boolean(image) &&
        typeof image === "object" &&
        typeof image.url === "string",
    )
  );
}

function isTrack(value: unknown): value is SpotifyTrack {
  if (!value || typeof value !== "object") return false;
  const track = value as Partial<SpotifyTrack>;
  return (
    typeof track.id === "string" &&
    typeof track.name === "string" &&
    Array.isArray(track.artists) &&
    track.artists.every(isArtist) &&
    isAlbum(track.album)
  );
}

function isRecentPlay(value: unknown): value is SpotifyRecentPlay {
  if (!value || typeof value !== "object") return false;
  const play = value as Partial<SpotifyRecentPlay>;
  return (
    typeof play.played_at === "string" &&
    Number.isFinite(Date.parse(play.played_at)) &&
    isTrack(play.track)
  );
}

function isRawListeningData(value: unknown): value is RawListeningData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<RawListeningData>;
  return (
    Array.isArray(data.recentPlays) &&
    data.recentPlays.every(isRecentPlay) &&
    (data.topTracks === null ||
      (Array.isArray(data.topTracks) && data.topTracks.every(isTrack)))
  );
}

export async function readListeningCache(
  userKey: string,
  period: Period,
  store: ListeningCacheStore = indexedDbStore,
  now = Date.now(),
): Promise<RawListeningData | null> {
  const key = cacheKey(userKey, period);
  const value = await store.get(key);
  if (value === undefined) return null;

  if (!value || typeof value !== "object") {
    await store.deleteMany([key]);
    throw new Error(
      "The saved listening cache is invalid. Refresh to reload your listening data.",
    );
  }

  const cache = value as Partial<CachedListeningData>;
  const savedAt = cache.savedAt;
  if (typeof savedAt !== "number" || !isRawListeningData(value)) {
    await store.deleteMany([key]);
    throw new Error(
      "The saved listening cache is invalid. Refresh to reload your listening data.",
    );
  }

  if (now - savedAt >= CACHE_LIFETIME_MS || savedAt > now) {
    await store.deleteMany([key]);
    return null;
  }

  return { recentPlays: value.recentPlays, topTracks: value.topTracks };
}

export async function writeListeningCache(
  userKey: string,
  period: Period,
  data: RawListeningData,
  store: ListeningCacheStore = indexedDbStore,
  now = Date.now(),
): Promise<void> {
  await store.set(cacheKey(userKey, period), { ...data, savedAt: now });
}

export async function clearListeningCache(
  userKey: string,
  store: ListeningCacheStore = indexedDbStore,
): Promise<void> {
  await store.deleteMany([
    cacheKey(userKey, "month"),
    cacheKey(userKey, "week"),
  ]);
}
