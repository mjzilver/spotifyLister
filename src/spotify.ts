import { collectSpotifyPages, type SpotifyPage } from "./spotify-pagination";
import type { SpotifyRecentPlay, SpotifyTrack } from "./types";

const API_BASE = "https://api.spotify.com/v1";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const TOKEN_KEY = "spotify-topster-token";
const VERIFIER_KEY = "spotify-topster-verifier";
const STATE_KEY = "spotify-topster-state";
const SCOPES = ["user-top-read", "user-read-recently-played"];

interface SpotifyToken {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  expires_at: number;
}

interface SpotifyErrorResponse {
  error?: string | { message?: string };
  error_description?: string;
}

function randomString(length: number): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export async function beginSpotifyLogin(
  clientId: string,
  redirectUri: string,
): Promise<void> {
  const verifier = randomString(64);
  const state = randomString(32);
  const challenge = await createCodeChallenge(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const authorizeUrl = new URL("https://accounts.spotify.com/authorize");
  authorizeUrl.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
    scope: SCOPES.join(" "),
  }).toString();
  window.location.assign(authorizeUrl);
}

async function tokenRequest(
  parameters: URLSearchParams,
): Promise<SpotifyToken> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: parameters,
  });
  const payload = (await response.json()) as SpotifyToken &
    SpotifyErrorResponse;
  if (!response.ok || !payload.access_token) {
    const description =
      payload.error_description ??
      (typeof payload.error === "object"
        ? payload.error.message
        : payload.error) ??
      "Spotify did not return an access token.";
    throw new Error(description);
  }
  return { ...payload, expires_at: Date.now() + payload.expires_in * 1000 };
}

export async function finishSpotifyLogin(
  search: string,
  clientId: string,
  redirectUri: string,
): Promise<boolean> {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  const error = params.get("error");
  if (!code && !error) return false;

  const expectedState = sessionStorage.getItem(STATE_KEY);
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  if (!expectedState || expectedState !== params.get("state")) {
    throw new Error(
      "Spotify sign-in could not be verified. Please try connecting again.",
    );
  }
  if (error) {
    throw new Error(
      params.get("error_description") ?? "Spotify sign-in was cancelled.",
    );
  }
  if (!code || !verifier) {
    throw new Error(
      "Spotify sign-in could not be completed. Please try connecting again.",
    );
  }

  const token = await tokenRequest(
    new URLSearchParams({
      client_id: clientId,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  );
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token));
  return true;
}

function readToken(): SpotifyToken | null {
  const saved = sessionStorage.getItem(TOKEN_KEY);
  if (!saved) return null;
  try {
    const token = JSON.parse(saved) as Partial<SpotifyToken>;
    if (
      typeof token.access_token !== "string" ||
      typeof token.expires_at !== "number" ||
      typeof token.expires_in !== "number"
    ) {
      throw new Error(
        "Saved Spotify sign-in data was invalid. Please connect again.",
      );
    }
    return {
      access_token: token.access_token,
      refresh_token: token.refresh_token,
      expires_in: token.expires_in,
      expires_at: token.expires_at,
    };
  } catch {
    sessionStorage.removeItem(TOKEN_KEY);
    throw new Error(
      "Saved Spotify sign-in data was invalid. Please connect again.",
    );
  }
}

async function refreshAccessToken(
  token: SpotifyToken,
  clientId: string,
): Promise<SpotifyToken> {
  if (!token.refresh_token) {
    sessionStorage.removeItem(TOKEN_KEY);
    throw new Error("Your Spotify session expired. Please connect again.");
  }
  try {
    const refreshed = await tokenRequest(
      new URLSearchParams({
        client_id: clientId,
        grant_type: "refresh_token",
        refresh_token: token.refresh_token,
      }),
    );
    const updated = {
      ...refreshed,
      refresh_token: refreshed.refresh_token ?? token.refresh_token,
    };
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(updated));
    return updated;
  } catch (error) {
    sessionStorage.removeItem(TOKEN_KEY);
    throw error;
  }
}

async function validToken(clientId: string): Promise<SpotifyToken> {
  const token = readToken();
  if (!token) throw new Error("Connect to Spotify to load your albums.");
  if (token.expires_at <= Date.now() + 30_000) {
    return refreshAccessToken(token, clientId);
  }
  return token;
}

async function spotifyGet<T>(url: string, clientId: string): Promise<T> {
  let token = await validToken(clientId);
  let response = await fetch(url, {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (response.status === 401 && token.refresh_token) {
    token = await refreshAccessToken(token, clientId);
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
  }
  if (!response.ok) {
    const payload = (await response
      .json()
      .catch(() => ({}))) as SpotifyErrorResponse;
    const description =
      typeof payload.error === "object" ? payload.error.message : payload.error;
    throw new Error(
      description || `Spotify request failed (${response.status}).`,
    );
  }
  return (await response.json()) as T;
}

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function getFourWeekTracks(
  clientId: string,
): Promise<SpotifyTrack[]> {
  return collectSpotifyPages<SpotifyTrack>(
    apiUrl("/me/top/tracks?time_range=short_term&limit=50"),
    (url) => spotifyGet<SpotifyPage<SpotifyTrack>>(url, clientId),
  );
}

export async function getRecentPlays(
  clientId: string,
  days: number,
): Promise<SpotifyRecentPlay[]> {
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const recentPlays = await collectSpotifyPages<SpotifyRecentPlay>(
    apiUrl(`/me/player/recently-played?limit=50&before=${Date.now()}`),
    (url) => spotifyGet<SpotifyPage<SpotifyRecentPlay>>(url, clientId),
    (page, currentUrl, spotifyNextUrl) => {
      if (page.items.length === 0) return null;
      const oldestPlay = page.items.reduce((oldest, play) =>
        Date.parse(play.played_at) < Date.parse(oldest.played_at)
          ? play
          : oldest,
      );
      const oldestPlayTime = Date.parse(oldestPlay.played_at);
      if (oldestPlayTime <= since) return null;
      if (spotifyNextUrl) return spotifyNextUrl;
      if (page.items.length < 50) return null;

      const nextUrl = new URL(currentUrl);
      nextUrl.searchParams.set("before", String(oldestPlayTime - 1));
      return nextUrl.toString();
    },
  );
  const uniquePlays = new Map<string, SpotifyRecentPlay>();
  for (const play of recentPlays) {
    if (Date.parse(play.played_at) >= since) {
      uniquePlays.set(`${play.played_at}:${play.track.id}`, play);
    }
  }
  return [...uniquePlays.values()];
}

export function signOutSpotify(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
}

export function hasSpotifySession(): boolean {
  return Boolean(readToken());
}

export async function getSpotifyCacheUserKey(): Promise<string> {
  const token = readToken();
  if (!token)
    throw new Error("Connect to Spotify before loading your album cache.");
  const identity = token.refresh_token ?? token.access_token;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identity),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
