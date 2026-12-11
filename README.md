# Spotify Challenge

[![CI](https://github.com/MarceloAugustoMonteiro/spotify-challenge/actions/workflows/ci.yml/badge.svg)](https://github.com/MarceloAugustoMonteiro/spotify-challenge/actions/workflows/ci.yml)

A full-stack application integrated with the Spotify Web API. Users can sign in with Spotify, browse their top artists and artist albums, and manage their playlist library.

The Next.js frontend communicates with an Express API that manages OAuth authentication, sessions, and Spotify requests. The application includes client-side query caching and automated tests. The interface is in Brazilian Portuguese.

## Features

- Spotify sign-in, session renewal, profile display, and logout.
- A Music Diary on the home page, showing up to 50 recent track plays grouped by local date, with timestamps and Spotify links.
- Top artists and artist albums with incremental pagination through a **Load more** button.
- Playlist listing, public playlist creation, and removal from the signed-in user's library.
- Responsive navigation, loading skeletons, and confirmation dialogs with keyboard focus management.
- Feedback for authentication failures, unavailable requests, Spotify access restrictions, and rate limits.

Playlist removal follows [Spotify's library behavior](https://developer.spotify.com/personal/documentation/web-api/concepts/playlists#there-is-no-delete): it removes the playlist from the current user's library; other followers retain access.

## Tech Stack

| Area                     | Technologies                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Frontend                 | Next.js 15 App Router, React 19, TypeScript 5, TanStack Query 5, CSS Modules                                         |
| Backend                  | Node.js 20, Express 5, TypeScript 5, Axios, Zod 4, JWT session cookies                                               |
| Development and delivery | pnpm 9.12.0 workspaces, Docker Compose, Vitest, Testing Library, Supertest, ESLint, Prettier, GitHub Actions, Render |

## Architecture

The repository contains two pnpm workspaces:

```text
apps/
├── api/
│   └── src/
│       ├── config/       # Environment validation
│       ├── http/         # Spotify HTTP client and error handling
│       ├── middleware/   # Session authentication
│       ├── routes/       # Internal HTTP endpoints
│       ├── services/     # Spotify integration and OAuth state validation
│       └── session/      # Session storage, token renewal, and cookies
└── web/
    ├── app/             # Pages, page-specific components, and styles
    ├── components/      # Shared UI components and SVG icons
    ├── hooks/           # Authentication and resource queries
    ├── providers/       # Shared query client
    └── utils/           # API request helpers
```

The browser calls the Express API with cookies. The API validates requests, resolves the user's session, and calls Spotify using credentials held on the server. Resource data is fetched by client components through TanStack Query.

Sign-in uses the Authorization Code flow with a browser-bound, single-use OAuth `state` valid for ten minutes. A signed HttpOnly cookie identifies a server-side session; Spotify access and refresh tokens are not included in the cookie or returned to the frontend. Sessions last up to 24 hours, and access tokens are renewed before protected requests when necessary.

Resource queries are keyed by session identity and remain fresh for five minutes. Logout clears cached user data. Playlist changes restart pagination to account for shifted offsets, and playlist mutations are not retried automatically.

Cache settings are centralized in [queryConfig.ts](apps/web/utils/queryConfig.ts). Inactive resource data is retained for ten minutes. Session discovery has a 30-second freshness window and normally rechecks every minute without calling Spotify. The profile is cached for the session and cleared on logout, session expiry, or account changes.

Listening history uses the same five-minute freshness window and can be refreshed manually. Repeated tracks are retained as separate listening events. Existing users must sign in again to grant the `user-read-recently-played` permission when prompted.

## Getting Started

Manual development uses Node.js 20 and pnpm 9.12.0, matching CI. Docker development uses Docker Engine with Compose v2.

### Configure the project

```bash
git clone https://github.com/MarceloAugustoMonteiro/spotify-challenge.git
cd spotify-challenge
cp .env.example .env
```

Edit `.env` using the [environment variables](#environment-variables) below. Replace the example Spotify credentials and `JWT_SECRET` before starting the application. Keep these files out of version control.

In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard):

1. Create or select an application with Web API access and copy its client ID and client secret into `.env`.
2. Register `http://127.0.0.1:3001/auth/callback` as a redirect URI. It must exactly match `SPOTIFY_REDIRECT_URI`.
3. Add any additional test accounts through the app's **User Management** page.

For [Personal access](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers), Spotify requires an active Premium subscription on the app owner's account and restricts access to the owner and allowlisted users. Publishing the frontend does not remove these restrictions.

Use `127.0.0.1` consistently for local development. Spotify permits HTTP for explicit loopback IP addresses but does not accept `localhost` as a [redirect URI](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri).

### Run with Docker

From the repository root:

```bash
docker compose up --build
```

Compose passes the root `.env` to both services and mounts the development source directories. The API runs with `tsx watch`; the web app runs with `next dev`.

### Run without Docker

Install the pinned package manager and workspace dependencies from the repository root:

```bash
corepack enable
corepack prepare pnpm@9.12.0 --activate
pnpm install --frozen-lockfile
cp .env apps/api/.env
```

The API loads `apps/api/.env` when started through its workspace script. Create `apps/web/.env.local` with only the frontend configuration:

```dotenv
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:3001
CORS_ORIGIN=http://127.0.0.1:3000
```

Run the API in one terminal, from the repository root:

```bash
pnpm --filter api dev
```

Run the frontend in a second terminal, also from the repository root:

```bash
pnpm --filter web dev
```

Open the application at [http://127.0.0.1:3000](http://127.0.0.1:3000). The API health endpoint is [http://127.0.0.1:3001/health](http://127.0.0.1:3001/health) and returns `{"ok":true}`.

## Environment Variables

| Variable                   | Consumer                   | Purpose and local value                                                                                                     |
| -------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `SPOTIFY_CLIENT_ID`        | API                        | Client ID from your Spotify application.                                                                                    |
| `SPOTIFY_CLIENT_SECRET`    | API                        | Client secret from your Spotify application; keep it on the server.                                                         |
| `SPOTIFY_REDIRECT_URI`     | API                        | OAuth callback: `http://127.0.0.1:3001/auth/callback`.                                                                      |
| `JWT_SECRET`               | API                        | Random signing key for session cookies; production requires at least 32 characters.                                         |
| `COOKIE_NAME`              | API                        | Session cookie name; defaults to `sp_session`.                                                                              |
| `PORT`                     | API                        | Listening port; defaults to `3001`. Keep the default for the provided Compose port mapping.                                 |
| `CORS_ORIGIN`              | API; Next.js configuration | Frontend origin and post-login destination: `http://127.0.0.1:3000`. Also used to configure the local `localhost` redirect. |
| `NEXT_PUBLIC_API_BASE_URL` | Web                        | Browser-facing API URL: `http://127.0.0.1:3001`. Embedded in production frontend builds.                                    |
| `NODE_ENV`                 | API and Web                | Runtime mode; `production` enables Secure API session cookies with `SameSite=None`.                                         |

The API reads `PORT`; the `API_PORT` and `COOKIE_DOMAIN` entries currently present in [.env.example](.env.example) are not consumed by the application.

To generate a signing key locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

## Available Scripts

Run these commands from the repository root. The scripts are defined in [package.json](package.json) and the [API](apps/api/package.json) and [web](apps/web/package.json) workspace manifests.

| Command                 | Purpose                                               |
| ----------------------- | ----------------------------------------------------- |
| `pnpm dev`              | Start the Docker Compose development environment.     |
| `pnpm --filter api dev` | Start the API with source watching.                   |
| `pnpm --filter web dev` | Start the Next.js development server.                 |
| `pnpm build`            | Build both applications.                              |
| `pnpm lint`             | Check formatting and run both application linters.    |
| `pnpm test`             | Run both test suites once.                            |
| `pnpm format`           | Format the configured source and configuration files. |
| `pnpm lint:fix`         | Apply formatting and automatic lint fixes.            |

## API Overview

These are the project's internal endpoints on the Express API, not Spotify Web API URLs. Authenticated endpoints use the HttpOnly session cookie; browser requests must include credentials.

| Method   | Path                      | Authentication    | Behavior                                                                               |
| -------- | ------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| `GET`    | `/health`                 | None              | Application health response.                                                           |
| `GET`    | `/auth/login`             | None              | Start Spotify authorization.                                                           |
| `GET`    | `/auth/callback`          | Valid OAuth state | Validate the callback, exchange the code, and establish a session.                     |
| `GET`    | `/auth/session`           | None              | Inspect the local session without contacting Spotify; anonymous sessions return `200`. |
| `POST`   | `/auth/refresh`           | Session           | Renew the Spotify access token.                                                        |
| `POST`   | `/auth/logout`            | Optional          | Revoke the local session and clear its cookie.                                         |
| `GET`    | `/api/me`                 | Session           | Read the Spotify profile.                                                              |
| `GET`    | `/api/top-artists`        | Session           | List the user's top artists.                                                           |
| `GET`    | `/api/recently-played`    | Session           | Read up to 50 recent track plays; no additional pagination.                            |
| `GET`    | `/api/artists/:id`        | Session           | Read an artist's details.                                                              |
| `GET`    | `/api/artists/:id/albums` | Session           | List an artist's albums and singles.                                                   |
| `GET`    | `/api/playlists`          | Session           | List the user's playlists.                                                             |
| `POST`   | `/api/playlists`          | Session           | Create a playlist; returns `201` with the Spotify response.                            |
| `DELETE` | `/api/playlists/:id`      | Session           | Remove a playlist from the user's library; returns `204`.                              |

Artist, album, and playlist lists accept `limit` and `offset`, defaulting to `20` and `0`; the maximum limit is `50`. Playlist creation accepts `name`, optional `description`, and optional `isPublic` (default `false`). The frontend explicitly creates public playlists. Creation uses Spotify's `POST /v1/me/playlists` without a profile lookup; removal uses `DELETE /v1/me/library`.

## Testing

Both applications use Vitest. API tests use Supertest to exercise authentication, OAuth state validation, session expiry and renewal, input validation, and upstream error handling. Frontend tests use Testing Library to exercise navigation caching, pagination, playlist mutations, loading and error states, and keyboard interactions.

Spotify responses are mocked in automated tests; a live account is needed to verify the complete sign-in and playlist flows.

```bash
pnpm --filter api test
pnpm --filter web test
pnpm --filter web test:watch
pnpm --filter web test:coverage
```

## Deployment

[render.yaml](render.yaml) defines two native Node.js services built from `main`: `spotify-challenge-api` and `spotify-challenge-web`. Each application has its own build and start command; the API exposes `/health` for health checks. Docker Compose targets local development.

Configure Spotify credentials, an HTTPS callback URL, and the frontend origin on the API service. Set `NEXT_PUBLIC_API_BASE_URL` on the web service before building, and register the production callback in the Spotify Dashboard. `CORS_ORIGIN` must match the frontend origin. Render supplies the API listening `PORT`.

The [GitHub Actions workflow](.github/workflows/ci.yml) installs the pinned pnpm version, checks formatting and lint, runs both test suites, and builds both applications on its configured pushes and pull requests. Deployment is configured separately through the Render blueprint.

## Known Limitations

- Sessions and pending OAuth attempts are stored in memory. API restarts, including development reloads, require signing in again. Multiple API instances require a shared store with expiration and atomic OAuth state consumption.
- Live data depends on Spotify's access rules, granted permissions, and [Personal account quotas and rate limits](https://developer.spotify.com/personal/documentation/web-api/concepts/rate-limits-personal).
