import {
  rankAlbumsByPlays,
  rankAlbumsFromTopTracks,
  rankTracksByPlays,
} from "./ranking";
import {
  clearListeningCache,
  readListeningCache,
  writeListeningCache,
} from "./listening-cache";
import { SPOTIFY_CLIENT_ID } from "./config";
import {
  beginSpotifyLogin,
  finishSpotifyLogin,
  getFourWeekTracks,
  getRecentPlays,
  getSpotifyCacheUserKey,
  hasSpotifySession,
  signOutSpotify,
} from "./spotify";
import { renderApp, type ViewState } from "./view";
import type { AlbumRanking, PlayedTrack } from "./types";

const clientId = SPOTIFY_CLIENT_ID.trim();
const redirectUri = new URL(
  import.meta.env.BASE_URL,
  window.location.origin,
).toString();
const state: ViewState = {
  clientConfigured: Boolean(clientId),
  connected: false,
  busy: false,
  errorMessage: "",
  period: "month",
  activeTab: "rankings",
  columns: 3,
  rankings: { month: null, week: null },
  tracks: { month: null, week: null },
  topAlbums: { month: null, week: null },
  removedAlbumIds: [],
};

function render(): void {
  renderApp(state);
}

async function loadPeriod(force = false): Promise<void> {
  if (
    !clientId ||
    !state.connected ||
    state.busy ||
    (!force &&
      state.rankings[state.period] &&
      state.tracks[state.period] &&
      state.topAlbums[state.period])
  ) {
    return;
  }

  state.busy = true;
  state.errorMessage = "";
  if (force) {
    state.rankings = { month: null, week: null };
    state.tracks = { month: null, week: null };
    state.topAlbums = { month: null, week: null };
    state.removedAlbumIds = [];
  }
  render();
  try {
    const userKey = await getSpotifyCacheUserKey();
    let cacheWarning = "";
    if (force) {
      try {
        await clearListeningCache(userKey);
      } catch (error) {
        cacheWarning = `Could not clear the listening cache: ${
          error instanceof Error ? error.message : "Unknown cache error."
        }`;
      }
    }

    let data = force ? null : await readListeningCache(userKey, state.period);
    if (!data) {
      if (state.period === "month") {
        const [topTracks, recentPlays] = await Promise.all([
          getFourWeekTracks(clientId),
          getRecentPlays(clientId, 28),
        ]);
        data = { topTracks, recentPlays };
      } else {
        data = {
          topTracks: null,
          recentPlays: await getRecentPlays(clientId, 7),
        };
      }
    }

    const recentTracks = data.recentPlays.map(({ track }) => track);
    const rankings: AlbumRanking[] = data.topTracks
      ? rankAlbumsFromTopTracks(data.topTracks)
      : rankAlbumsFromTopTracks(recentTracks);
    const listedTracks = data.topTracks
      ? [...data.topTracks, ...recentTracks]
      : recentTracks;
    const playedTracks: PlayedTrack[] = rankTracksByPlays(
      recentTracks,
      listedTracks,
    );
    state.tracks[state.period] = playedTracks;
    state.topAlbums[state.period] = data.topTracks
      ? rankAlbumsFromTopTracks(data.topTracks)
      : rankAlbumsByPlays(recentTracks);
    state.rankings[state.period] = rankings;
    try {
      await writeListeningCache(userKey, state.period, data);
    } catch (error) {
      cacheWarning = `Listening data loaded, but could not be cached: ${
        error instanceof Error ? error.message : "Unknown cache error."
      }`;
    }
    state.errorMessage = cacheWarning;
  } catch (error) {
    state.errorMessage =
      error instanceof Error ? error.message : "Could not load albums.";
    try {
      state.connected = hasSpotifySession();
    } catch (sessionError) {
      state.errorMessage =
        sessionError instanceof Error
          ? sessionError.message
          : "Your Spotify session is invalid.";
      state.connected = false;
    }
  } finally {
    state.busy = false;
    render();
  }
}

async function connect(): Promise<void> {
  state.busy = true;
  state.errorMessage = "";
  render();
  try {
    await beginSpotifyLogin(clientId, redirectUri);
  } catch (error) {
    state.errorMessage =
      error instanceof Error
        ? error.message
        : "Could not start Spotify sign-in.";
    state.busy = false;
    render();
  }
}

function handleClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLButtonElement>("button");
  if (!button || button.disabled) return;

  const { action, period, columns } = button.dataset;
  if (action === "connect") {
    void connect();
  } else if (action === "disconnect") {
    signOutSpotify();
    state.connected = false;
    state.rankings = { month: null, week: null };
    state.tracks = { month: null, week: null };
    state.topAlbums = { month: null, week: null };
    state.removedAlbumIds = [];
    state.errorMessage = "";
    render();
  } else if (action === "refresh") {
    void loadPeriod(true);
  } else if (
    button.dataset.tab === "rankings" ||
    button.dataset.tab === "tracks" ||
    button.dataset.tab === "top-albums"
  ) {
    state.activeTab = button.dataset.tab;
    render();
  } else if (action === "remove-album") {
    const albumId = button.dataset.albumId;
    if (albumId && !state.removedAlbumIds.includes(albumId)) {
      state.removedAlbumIds = [...state.removedAlbumIds, albumId];
      render();
    }
  } else if (period === "month" || period === "week") {
    state.period = period;
    state.removedAlbumIds = [];
    state.errorMessage = "";
    render();
    if (
      !state.rankings[state.period] ||
      !state.tracks[state.period] ||
      !state.topAlbums[state.period]
    ) {
      void loadPeriod();
    }
  } else if (columns === "3" || columns === "5") {
    state.columns = columns === "3" ? 3 : 5;
    render();
  }
}

async function handleCallback(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("code") && !params.has("error")) return;
  try {
    await finishSpotifyLogin(window.location.search, clientId, redirectUri);
  } finally {
    window.history.replaceState({}, document.title, redirectUri);
  }
}

async function initialize(): Promise<void> {
  render();
  if (!clientId) return;
  try {
    await handleCallback();
    state.connected = hasSpotifySession();
    if (state.connected) await loadPeriod();
  } catch (error) {
    state.errorMessage =
      error instanceof Error ? error.message : "Could not connect to Spotify.";
    render();
  }
}

export function startApp(): void {
  const appElement = document.querySelector<HTMLDivElement>("#app");
  if (!appElement) throw new Error("The app container could not be found.");
  appElement.addEventListener("click", handleClick);
  void initialize();
}
