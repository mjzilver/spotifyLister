import { rankAlbumsFromTopTracks } from "./ranking";
import { SPOTIFY_CLIENT_ID } from "./config";
import {
  beginSpotifyLogin,
  finishSpotifyLogin,
  getSevenDayAlbums,
  getFourWeekTracks,
  hasSpotifySession,
  signOutSpotify,
} from "./spotify";
import type { AlbumRanking } from "./types";
import "./style.css";

type Period = "month" | "week";

function getAppElement(): HTMLDivElement {
  const element = document.querySelector<HTMLDivElement>("#app");
  if (!element) throw new Error("The app container could not be found.");
  return element;
}

const app = getAppElement();

const clientId = SPOTIFY_CLIENT_ID.trim();
const redirectUri = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
const rankings: Record<Period, AlbumRanking[] | null> = { month: null, week: null };
let period: Period = "month";
let columns: 3 | 5 = 3;
let connected = false;
let busy = false;
let errorMessage = "";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

function periodCopy(): { heading: string; caption: string; metric: string } {
  return period === "month"
    ? {
        heading: "Your recent month",
        caption:
          "Spotify’s roughly four-week top tracks, grouped by album. The rank reflects how many of your top tracks are from each album, not exact album play counts.",
        metric: "top tracks",
      }
    : {
        heading: "Your recent week",
        caption:
          "Albums ranked by plays in Spotify’s available listening history from the last 7 days. Spotify may return only part of your history.",
        metric: "plays",
      };
}

function coverMarkup(album: AlbumRanking, rank: number): string {
  const image = album.imageUrl
    ? `<img src="${escapeHtml(album.imageUrl)}" alt="${escapeHtml(album.name)} album cover" loading="lazy" decoding="async">`
    : `<div class="cover-placeholder" aria-hidden="true">${escapeHtml(album.name.slice(0, 2).toUpperCase())}</div>`;
  return `<div class="cover" data-album="${escapeHtml(album.name)}" aria-label="Rank ${rank}: ${escapeHtml(album.name)}">${image}<span class="cover-rank">${String(rank).padStart(2, "0")}</span></div>`;
}

function renderBoard(): string {
  const selected = rankings[period];
  const visibleAlbums = selected?.slice(0, columns * columns) ?? [];
  const copy = periodCopy();
  const resultMarkup =
    busy && !selected
      ? `<div class="empty-state"><span class="spinner" aria-hidden="true"></span><p>Listening closely…</p></div>`
      : errorMessage
        ? `<div class="empty-state"><p>${escapeHtml(errorMessage)}</p><button class="button button-secondary" data-action="refresh">Try again</button></div>`
        : selected?.length
          ? `<div class="board">
              <div class="cover-grid columns-${columns}" aria-label="${columns} by ${columns} album cover grid">
                ${visibleAlbums.map((album, index) => coverMarkup(album, index + 1)).join("")}
              </div>
              <ol class="album-list">
                ${visibleAlbums
                  .map(
                    (album, index) => `<li>
                      <span class="list-rank">${String(index + 1).padStart(2, "0")}</span>
                      <span class="list-copy"><span class="album-name">${escapeHtml(album.name)}</span><span class="artist-name">${escapeHtml(album.artists.join(", "))}</span></span>
                      <span class="album-count">${album.count} ${copy.metric}</span>
                    </li>`,
                  )
                  .join("")}
              </ol>
            </div>`
          : selected
            ? `<div class="empty-state"><p>No plays from this period were available.</p></div>`
            : `<div class="empty-state"><span class="spinner" aria-hidden="true"></span><p>Preparing your albums…</p></div>`;

  return `<section class="listening-panel" aria-labelledby="period-heading">
    <div class="section-heading">
      <div>
        <p class="eyebrow">${period === "month" ? "THE LAST ~4 WEEKS" : "THE LAST 7 DAYS"}</p>
        <h2 id="period-heading">${copy.heading}</h2>
      </div>
      ${selected ? `<span class="result-count">${selected.length} albums found</span>` : ""}
    </div>
    <p class="period-caption">${copy.caption}</p>
    ${resultMarkup}
  </section>`;
}

function render(): void {
  const body = !clientId
    ? `<section class="welcome-card">
        <p class="eyebrow">YOUR LISTENING, ON DISPLAY</p>
        <h2>One little grid.<br>All your recent favorites.</h2>
        <p>Add your Spotify app’s public client ID to get started. It is not a client secret; Spotify’s PKCE sign-in keeps this site backend-free.</p>
        <a class="button button-primary" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Open Spotify Developer Dashboard <span aria-hidden="true">↗</span></a>
        <p class="setup-note">For setup steps, see the project README.</p>
      </section>`
    : connected
      ? `<section class="dashboard">
          <div class="dashboard-top">
            <div class="period-switch" role="group" aria-label="Listening period">
              <button class="period-button ${period === "month" ? "active" : ""}" data-period="month" ${busy ? "disabled" : ""}>Recent month</button>
              <button class="period-button ${period === "week" ? "active" : ""}" data-period="week" ${busy ? "disabled" : ""}>Recent week</button>
            </div>
            <div class="dashboard-actions">
              <div class="size-switch" role="group" aria-label="Grid size">
                <button class="size-button ${columns === 3 ? "active" : ""}" data-columns="3" aria-pressed="${columns === 3}" aria-label="Show a 3 by 3 grid">3 × 3</button>
                <button class="size-button ${columns === 5 ? "active" : ""}" data-columns="5" aria-pressed="${columns === 5}" aria-label="Show a 5 by 5 grid">5 × 5</button>
              </div>
              <button class="icon-button" data-action="refresh" aria-label="Refresh albums" title="Refresh albums" ${busy ? "disabled" : ""}>↻</button>
              <button class="text-button" data-action="sign-out">Disconnect</button>
            </div>
          </div>
          ${renderBoard()}
        </section>`
      : `<section class="welcome-card">
          <p class="eyebrow">YOUR LISTENING, ON DISPLAY</p>
          <h2>One little grid.<br>All your recent favorites.</h2>
          <p>Make a Topsters-inspired board from your Spotify albums. Pick the last week or recent month, then choose your grid size.</p>
          <button class="button button-primary" data-action="connect" ${busy ? "disabled" : ""}>${busy ? "Connecting…" : "Connect with Spotify"} <span aria-hidden="true">↗</span></button>
          <p class="setup-note">Your sign-in stays in this browser session. This site never sees a client secret.</p>
          ${errorMessage ? `<p class="error-message" role="alert">${escapeHtml(errorMessage)}</p>` : ""}
        </section>`;

  app.innerHTML = `<div class="site-shell">
    <header class="site-header">
      <a class="wordmark" href="${escapeHtml(import.meta.env.BASE_URL)}" aria-label="topster home"><span class="wordmark-mark">t.</span>topster</a>
      <span class="header-note">AN ALBUM BOARD FOR YOUR LISTENING</span>
    </header>
    <main>
      <section class="intro">
        <p class="eyebrow">MADE FROM YOUR SPOTIFY HISTORY</p>
        <h1>Your music,<br><span>in good company.</span></h1>
      </section>
      ${body}
    </main>
    <footer><span>Made for the albums you keep coming back to.</span><span>Private by design · No backend</span></footer>
  </div>`;

  app.querySelector<HTMLButtonElement>('[data-action="connect"]')?.addEventListener("click", () => {
    void connect();
  });
  app.querySelector<HTMLButtonElement>('[data-action="sign-out"]')?.addEventListener("click", () => {
    signOutSpotify();
    connected = false;
    rankings.month = null;
    rankings.week = null;
    errorMessage = "";
    render();
  });
  app.querySelector<HTMLButtonElement>('[data-action="refresh"]')?.addEventListener("click", () => {
    void loadPeriod(true);
  });
  app.querySelectorAll<HTMLButtonElement>("[data-period]").forEach((button) => {
    button.addEventListener("click", () => {
      const newPeriod = button.dataset.period;
      if ((newPeriod !== "month" && newPeriod !== "week") || period === newPeriod) return;
      period = newPeriod;
      errorMessage = "";
      render();
      if (!rankings[period]) void loadPeriod();
    });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-columns]").forEach((button) => {
    button.addEventListener("click", () => {
      const newColumns = Number(button.dataset.columns);
      if (newColumns !== 3 && newColumns !== 5) return;
      columns = newColumns;
      render();
    });
  });
  app.querySelectorAll<HTMLImageElement>(".cover img").forEach((image) => {
    image.addEventListener("error", () => {
      const placeholder = document.createElement("div");
      placeholder.className = "cover-placeholder";
      placeholder.setAttribute("aria-hidden", "true");
      placeholder.textContent = image.alt.slice(0, 2).toUpperCase();
      image.replaceWith(placeholder);
    });
  });
}

async function connect(): Promise<void> {
  if (!clientId) return;
  busy = true;
  errorMessage = "";
  render();
  try {
    await beginSpotifyLogin(clientId, redirectUri);
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Could not start Spotify sign-in.";
    busy = false;
    render();
  }
}

async function loadPeriod(force = false): Promise<void> {
  if (!clientId || !connected || busy || (!force && rankings[period])) return;
  busy = true;
  errorMessage = "";
  render();
  try {
    rankings[period] =
      period === "month"
        ? rankAlbumsFromTopTracks(await getFourWeekTracks(clientId))
        : await getSevenDayAlbums(clientId);
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Could not load your Spotify albums.";
    try {
      connected = hasSpotifySession();
    } catch (sessionError) {
      errorMessage =
        sessionError instanceof Error ? sessionError.message : "Your Spotify session is invalid.";
      connected = false;
    }
  } finally {
    busy = false;
    render();
  }
}

async function start(): Promise<void> {
  render();
  if (!clientId) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const isCallback = params.has("code") || params.has("error");
    if (isCallback) {
      try {
        await finishSpotifyLogin(window.location.search, clientId, redirectUri);
      } finally {
        window.history.replaceState({}, document.title, redirectUri);
      }
    }
    connected = hasSpotifySession();
    if (connected) await loadPeriod();
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Could not connect to Spotify.";
    render();
  }
}

void start();
