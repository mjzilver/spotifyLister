# topster

A small, static Spotify album board. Connect your account to make a Topsters-inspired grid of albums from your recent listening. Choose a recent week or Spotify's roughly four-week top tracks, and switch between 3×3 and 5×5.

The app runs entirely in your browser. Spotify's Authorization Code with PKCE flow does not require a client secret or a backend.

## Run locally

1. Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Add `http://localhost:5173/` to the app's Redirect URIs.
3. Paste your app's client ID into `src/config.ts`.
4. Run `make install`, then `make dev`, and open the local address Vite prints. `make host` is an alias for the development server.

The client ID is public app configuration, not a secret, and is included in the frontend bundle. It is fine to commit it in `src/config.ts`. Do not put a Spotify client secret in this project.

## Publish on GitHub Pages

1. Push the repository to GitHub using the `main` branch.
2. Set the client ID in `src/config.ts` and push the change.
3. Enable **Settings → Pages → Build and deployment → GitHub Actions**.
4. In the Spotify Developer Dashboard, add the Pages URL as a Redirect URI. For a project site, it is `https://OWNER.github.io/REPOSITORY/`. For a user or organization site named `OWNER.github.io`, it is `https://OWNER.github.io/`.
5. Push to `main` or run the **Deploy to GitHub Pages** workflow manually.

The workflow builds and deploys the `dist` folder. Vite sets the correct repository subpath automatically for project sites. The app uses that same Pages URL as its OAuth callback, so register it exactly, including the trailing slash.

## How rankings work

- **Recent week:** counts albums in Spotify's recently played records from the last seven days. Spotify controls which recent plays are available, so this may not include a complete week.
- **Recent month:** groups albums found in Spotify's short-term top tracks (roughly four weeks). Spotify does not provide a top-albums endpoint or exact per-album play counts; the album rank is based on the number of tracks from each album in the returned top tracks.

OAuth tokens stay in the current browser session and are cleared when you disconnect. Listening data is requested from Spotify when you load a period and is not sent to an app server.

## Commands

- `make install` — install the locked dependencies
- `make dev` / `make host` — run the local development server at `http://localhost:5173/`
- `make test` — run tests
- `make build` — type-check and create the production site in `dist`
- `make preview` — serve the production build locally
- `make check` — run tests and build
- `npm run dev` — local development server
- `npm test` — ranking tests
- `npm run build` — type-check and create the production site in `dist`
