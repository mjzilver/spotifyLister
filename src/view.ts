import type { AlbumRanking } from "./types";

export type Period = "month" | "week";

export interface ViewState {
  clientConfigured: boolean;
  connected: boolean;
  busy: boolean;
  errorMessage: string;
  period: Period;
  columns: 3 | 5;
  rankings: Record<Period, AlbumRanking[] | null>;
}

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

function renderCover(album: AlbumRanking, rank: number): string {
  const image = album.imageUrl
    ? `<img src="${escapeHtml(album.imageUrl)}" alt="${escapeHtml(album.name)} album cover" loading="lazy" decoding="async">`
    : `<div class="cover-placeholder" aria-hidden="true">${escapeHtml(album.name.slice(0, 2).toUpperCase())}</div>`;

  return `<div class="cover" aria-label="Rank ${rank}: ${escapeHtml(album.name)}">
    ${image}
    <span class="cover-rank">${String(rank).padStart(2, "0")}</span>
  </div>`;
}

function renderAlbumList(albums: AlbumRanking[], period: Period): string {
  const metric = period === "month" ? "tracks" : "plays";

  return `<ol class="album-list">
    ${albums
      .map(
        (album, index) => `<li>
          <span class="list-rank">${String(index + 1).padStart(2, "0")}</span>
          <span class="list-copy">
            <span class="album-name">${escapeHtml(album.name)}</span>
            <span class="artist-name">${escapeHtml(album.artists.join(", "))}</span>
          </span>
          <span class="album-count">${album.count} ${metric}</span>
        </li>`,
      )
      .join("")}
  </ol>`;
}

function renderBoard(state: ViewState): string {
  const albums = state.rankings[state.period];
  const visibleAlbums = albums?.slice(0, state.columns * state.columns) ?? [];
  const heading = state.period === "month" ? "Last 4 weeks" : "Last 7 days";
  const caption =
    state.period === "month"
      ? "Top tracks grouped by album. Counts show tracks per album."
      : "Albums ranked by plays in Spotify's available listening history.";

  let contents: string;
  if (state.busy && !albums) {
    contents = `<div class="empty-state"><span class="spinner" aria-hidden="true"></span><p>Loading albums</p></div>`;
  } else if (state.errorMessage) {
    contents = `<div class="empty-state"><p>${escapeHtml(state.errorMessage)}</p><button class="button button-outline" data-action="refresh">Try again</button></div>`;
  } else if (visibleAlbums.length) {
    contents = `<div class="board">
      <div class="cover-grid columns-${state.columns}" aria-label="${state.columns} by ${state.columns} album cover grid">
        ${visibleAlbums.map((album, index) => renderCover(album, index + 1)).join("")}
      </div>
      ${renderAlbumList(visibleAlbums, state.period)}
    </div>`;
  } else {
    contents = `<div class="empty-state"><p>No albums found for this period.</p></div>`;
  }

  return `<section class="listening-panel" aria-labelledby="period-heading">
    <div class="section-heading">
      <div>
        <p class="eyebrow">${state.period === "month" ? "04 WEEKS" : "07 DAYS"} / LISTENING REPORT</p>
        <h2 id="period-heading">${heading}</h2>
      </div>
      ${albums ? `<span class="result-count">${albums.length} ALBUMS</span>` : ""}
    </div>
    <p class="period-caption">${caption}</p>
    ${contents}
  </section>`;
}

function renderControls(state: ViewState): string {
  const disabled = state.busy ? "disabled" : "";
  return `<div class="dashboard-top">
    <div class="control-group" role="group" aria-label="Listening period">
      <button class="control-button ${state.period === "month" ? "active" : ""}" data-period="month" ${disabled}>04 WEEKS</button>
      <button class="control-button ${state.period === "week" ? "active" : ""}" data-period="week" ${disabled}>07 DAYS</button>
    </div>
    <div class="dashboard-actions">
      <div class="control-group size-switch" role="group" aria-label="Grid size">
        <button class="control-button ${state.columns === 3 ? "active" : ""}" data-columns="3" aria-pressed="${state.columns === 3}" aria-label="Show a 3 by 3 grid">3 × 3</button>
        <button class="control-button ${state.columns === 5 ? "active" : ""}" data-columns="5" aria-pressed="${state.columns === 5}" aria-label="Show a 5 by 5 grid">5 × 5</button>
      </div>
      <button class="refresh-button" data-action="refresh" aria-label="Refresh albums" title="Refresh albums" ${disabled}>↻</button>
      <button class="text-button" data-action="disconnect">Disconnect</button>
    </div>
  </div>`;
}

export function renderApp(state: ViewState): void {
  const app = document.querySelector<HTMLDivElement>("#app");
  if (!app) throw new Error("The app container could not be found.");

  const content = !state.clientConfigured
    ? `<section class="welcome-card"><p class="eyebrow">SETUP REQUIRED</p><h2>Spotify is not configured.</h2></section>`
    : state.connected
      ? `<section class="dashboard">
          ${renderControls(state)}
          ${renderBoard(state)}
        </section>`
      : `<section class="welcome-card">
          <p class="eyebrow">YOUR LISTENING / YOUR DATA</p>
          <p>Connect Spotify to see your most-played albums.</p>
          <button class="button button-primary" data-action="connect" ${state.busy ? "disabled" : ""}>${state.busy ? "Connecting…" : "Connect Spotify"} <span aria-hidden="true">↗</span></button>
          ${state.errorMessage ? `<p class="error-message" role="alert">${escapeHtml(state.errorMessage)}</p>` : ""}
        </section>`;

  app.innerHTML = `<div class="site-shell">
    <header class="site-header">
      <a class="wordmark" href="${escapeHtml(import.meta.env.BASE_URL)}" aria-label="Side B home">SIDE B<span class="wordmark-slash">/</span></a>
      <span class="header-note">SPOTIFY / ALBUM CHARTS</span>
    </header>
    <main>
      <section class="intro">
        <p class="eyebrow">YOUR RECENT LISTENING <span aria-hidden="true">///</span></p>
      </section>
      ${content}
    </main>
    <footer><span>SIDE B / SPOTIFY ALBUM CHARTS</span><span>YOUR DATA STAYS IN THIS BROWSER</span></footer>
  </div>`;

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
