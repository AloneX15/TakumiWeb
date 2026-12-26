# TakumiWeb

Website, account system and API for **[Takumi Launcher](https://github.com/AloneX15/TakumiLauncher)**, served at
**takumilabs.org**.

One SvelteKit app covers three things:

| Part | What it does | Where |
| --- | --- | --- |
| Public site | Home page, news/blog, guides, launcher downloads, sign-up and sign-in | `/`, `/noticias`, `/guias`, `/descargas`, `/registro`, `/login`, `/cuenta` |
| Admin panel | Publish news, manage launcher releases, manage users | `/admin` |
| Private instances | Event modpacks that only invited members can play | `/instancias`, `/i/<token>` |
| API | Launcher sign-in, news feed, update check, release publishing from CI, private instances, Takumi Gate, skins | `/api/*` |

Every Takumi Launcher user needs a Takumi account. Accounts are created **only on this website**: the launcher's
"Regístrate" button opens `/registro`, and the launcher signs in against this API. See
**[docs/launcher-integration.md](docs/launcher-integration.md)** for the full contract between the two projects.

| Document | For |
| --- | --- |
| [docs/launcher-integration.md](docs/launcher-integration.md) | The API and behaviour shared with the launcher, Takumi Gate and Takumi Skins |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Production: VPS, Caddy, deploys, rollback, backups, domain migration (Spanish) |
| [CLAUDE.md](CLAUDE.md) | Rules every change must follow because of the production server (Spanish) |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability |

---

## Stack

- **SvelteKit 2** (Svelte 5) with `@sveltejs/adapter-node`: server-rendered pages, form actions, JSON endpoints
- **PostgreSQL** via **Drizzle ORM**; SQL migrations live in [`drizzle/`](drizzle/) and run automatically on startup
- **PGlite** (embedded Postgres) when `DATABASE_URL` is empty, so local development needs no database server
- **Argon2id** password hashing (`@node-rs/argon2`)
- **Markdown** for posts and release notes (`marked` + `sanitize-html`)
- Same dark/crimson palette and fox logo as the launcher

The app is stateless apart from the database, so it can run as several instances behind a load balancer.

## Features

**Public site**
- Home page with a download button for the latest stable launcher release and the latest news
- News section with three categories (news, launcher updates, blog), filters and pagination; each post has its own page
- Downloads page: latest release, beta channel, full version history with notes, SHA-256 and file size;
  downloads are counted and redirected to the installer on GitHub Releases
- Minecraft guides (`/guias`), written in Markdown in `src/lib/server/guides/<language>/`, with their own slug in
  each language
- Two languages: Spanish at the root and English under `/en` (home, downloads, news, guides, sign-up, sign-in and
  "Mi cuenta"); a switch in the header and the footer. Texts live in `src/lib/i18n/`; pages announce each other with
  `hreflang`. News posts are written in Spanish only: their English page points its canonical URL to the Spanish one.
  The admin panel, private instances and the API stay in Spanish
- Search engines and link previews: `/robots.txt`, `/sitemap.xml`, `/noticias/rss.xml`, and for each public page a
  description, canonical URL, Open Graph tags and schema.org data (`<Seo>` and `src/lib/seo.ts`). **A new public page
  has to be added to `INDEXABLE_ROUTES` in `src/lib/seo.ts` and to `src/routes/sitemap.xml` (in both languages)**; any other route is
  answered with `X-Robots-Tag: noindex`
- Sign-up, sign-in, sign-out, e-mail confirmation (optional for the user) and password reset by e-mail
- "Mi cuenta": skin and cape, two-step verification (TOTP app and recovery codes), change e-mail and password, list of open sessions (browsers **and launchers**) with the option to
  close them, and delete the account: it is locked at once (signed out everywhere, launcher and Takumi Gate
  reject it) and erased 15 days later; until then support restores it from the admin panel. Sole owners of a
  private instance with other members must hand it over first; instances only they are in are erased with them

**Admin panel** (`/admin`, roles `editor` and `admin`)
- Dashboard: registered users, users active in the launcher (last 7 days), total downloads, published posts,
  current launcher version
- News: create, edit, publish/unpublish and delete posts with a Markdown editor and live preview
- Releases: list with download counts, add/edit manually, publish/unpublish, delete. Releases created by
  GitHub Actions show up here automatically
- Users (admin only): search and filter, create users with a role, edit username/e-mail/role, reset password,
  suspend with a reason, close sessions, delete, filter accounts pending deletion and restore them ("Recuperar
  cuenta"). The last active administrator cannot be demoted, suspended or deleted

**Private instances** (`/instancias`)
- Event instances only invited members can play; members are added by name or with an invite link (`/i/<token>`)
- Web file manager for the whole game folder (upload folders, edit configs, move, delete), with drafts and signed,
  numbered versions; locked folders stop players from adding their own mods
- Roles per instance: owner, manager, member. The launcher always updates to the published version before playing,
  keeps event mods and packs encrypted on disk and marks each copy with the player's name
- Event server key for the **Takumi Gate** mod: only members launching from Takumi Launcher can join, and players on an
  old version are warned and disconnected when the grace period of a mandatory update ends.
  See [docs/launcher-integration.md §7](docs/launcher-integration.md#7-private-instances)

**Roles**

| Role | Can do |
| --- | --- |
| `user` | Use the launcher and the account pages; be a member of private instances |
| `editor` | + news and releases in the admin panel; create private instances |
| `admin` | + user management; manage every private instance |

## Getting started

Requirements: **Node.js 22+** and **pnpm** (`npm install -g pnpm`).

```bash
pnpm install
cp .env.example .env     # set ADMIN_PASSWORD (8+ characters) at least
pnpm dev                 # http://localhost:5173
```

With `DATABASE_URL` empty the data is stored in `./data/pglite`. On first start the administrator from
`ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` is created (only while no admin exists). Delete `./data` to start
over.

Local launcher builds talk to `http://localhost:5173` by default, so they work against `pnpm dev` with no extra
configuration (see [docs/launcher-integration.md](docs/launcher-integration.md#5-pointing-the-launcher-at-another-server)).

### Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Development server with hot reload |
| `pnpm build` | Production build into `build/` |
| `pnpm start` | Run the production build (`node build`) |
| `pnpm check` | Type-check Svelte and TypeScript |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm db:generate` | Create a new SQL migration after editing `src/lib/server/db/schema.ts` |

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Production | `postgres://user:pass@host:5432/db`. Empty → embedded PGlite in `./data/pglite`, in development only: the production server refuses to start without it |
| `PGLITE_DIR` | No | Folder for the embedded database in development (default `./data/pglite`) |
| `DATABASE_POOL_SIZE` | No | PostgreSQL connections per instance (default 5) |
| `ORIGIN` | Production | Public URL, e.g. `https://takumilabs.org`. Used for form CSRF checks, the absolute links in the API, canonical URLs and the sitemap. The production server refuses to start without it, or with plain `http` other than localhost |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Development | First administrator; ignored once an admin exists. Not used in production: sign up and promote the account ([docs/DEPLOY.md §11](docs/DEPLOY.md#11-primer-administrador-y-verificación-en-dos-pasos)) |
| `TOTP_ENCRYPTION_KEY` | Production | 32 bytes in base64 (`openssl rand -base64 32`) that encrypt the two-factor (TOTP) secrets. In development a key is kept in `./data/totp-key` |
| `MANIFEST_SIGNING_KEY` | Production | Ed25519 private key (PKCS#8 DER, base64) that signs private instance manifests. **Never change it**: published launchers carry its public key. In development a key is kept in `./data/manifest-signing-key.der` |
| `STORAGE_DIR` | No | Folder for uploaded files (instance files, skins), stored by SHA-256. Must be persistent and backed up (default `./data/storage`) |
| `TAKUMI_GATE_INDEX_URL`, `TAKUMI_GATE_AUTO_UPDATE` | No | Development only: another Takumi Gate release index, or `false` to stop the hourly Gate updates |
| `SUPPORT_EMAIL` | No | Support address shown to users who delete their account (they have 15 days to ask for it back) |
| `RESEND_API_KEY` | No | [Resend](https://resend.com) API key for the account e-mails (confirm the address, reset the password). Empty → no e-mails and password reset is hidden; `pnpm dev` prints them to the console instead |
| `EMAIL_FROM` | No | Sender of those e-mails, on a domain verified in Resend (default `Takumi Launcher <no-reply@host of ORIGIN>`) |
| `RELEASE_API_TOKEN` | For CI releases | Shared secret the launcher's GitHub Actions uses to publish releases. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `ADDRESS_HEADER`, `XFF_DEPTH` | Behind a proxy | Real client IP for rate limiting, e.g. `X-Forwarded-For` and `1`. Only safe when the app can be reached **solely** through a proxy that appends the peer address, and `XFF_DEPTH` matches the number of trusted proxies (Caddy alone: 1; Cloudflare + Caddy: 2) |
| `BODY_SIZE_LIMIT` | For uploads | Largest request body adapter-node accepts, e.g. `600M` for instance files (streamed to `STORAGE_DIR`). Every other request is limited to 8 MB by the app |
| `SHUTDOWN_TIMEOUT` | No | Seconds to wait for requests in flight after SIGTERM before closing them (default 30) |
| `PORT`, `HOST` | No | Listening address of the production server (default `0.0.0.0:3000`) |

## Deployment

Production (VPS, Caddy, GitHub Actions → ghcr.io): **[docs/DEPLOY.md](docs/DEPLOY.md)**.

**Every push to `main` deploys to production.** Before changing the code, read the production constraints in
**[CLAUDE.md](CLAUDE.md)** (memory, request bodies, domain, migrations, environment variables, launcher API).

### Docker Compose (local testing: web + PostgreSQL)

```bash
cat > .env <<EOF
POSTGRES_PASSWORD=change-me
ORIGIN=http://localhost:3000
ADMIN_PASSWORD=change-me-too
RELEASE_API_TOKEN=generate-a-long-random-value
TOTP_ENCRYPTION_KEY=$(openssl rand -base64 32)
EOF
docker compose up -d --build
```

`docker-compose.yml` is for local testing; production uses `deploy/compose.prod.yml`. The site listens on
`127.0.0.1:3000`, on the host's loopback only. Put a reverse proxy with HTTPS on the same host in
front of it (Caddy, Nginx, Traefik…). Do not publish port 3000 on a public interface: the app trusts
`X-Forwarded-For`, so a client that could reach it directly could pick its own address and get around the sign-in
limits. HTTPS is required in production: session cookies are `Secure` and the launcher only talks to `https` servers.

### Without Docker

```bash
pnpm install --frozen-lockfile
pnpm build
DATABASE_URL=postgres://… ORIGIN=https://takumilabs.org node build
```

Copy `build/`, `drizzle/`, `static/`, `package.json` and production `node_modules` to the server. Migrations run on
startup.

### Health check

`GET /api/health` → `200 {"ok":true}` when the app and the database respond (`SELECT 1` within 2 seconds),
`503 {"ok":false}` otherwise.

### Scaling notes

- Run as many instances as needed against the same PostgreSQL; sessions live in the database.
- Login/registration rate limiting is in memory, per instance: 10 attempts per account and address every 10 minutes,
  50 per account from any address per hour, 60 per address on any account every 10 minutes, and 5 sign-ups per
  address per hour. With several instances, add rate limiting at the proxy as well.
- Expired sessions are purged on startup and every 6 hours.
- Public content (posts, releases, rendered Markdown) is cached in memory for 15 seconds
  (`src/lib/server/cache.ts`). The instance that handles an edit shows it at once; other instances within 15 seconds.

### Measured capacity

One Node process and PostgreSQL 17 on the same 8-core desktop (Ryzen 7 5800X), database seeded with **10,000 users**,
10,000 launcher sessions, 40 posts and 20 releases; 100 concurrent connections, load generator on the same machine.
No request failed in any scenario.

| Scenario | Requests/s | p50 | p99 |
| --- | --- | --- | --- |
| `GET /api/releases/latest` (launcher update check) | 7,850 | 11 ms | 21 ms |
| `GET /api/news` (launcher news) | 5,460 | 17 ms | 31 ms |
| `GET /api/launcher/me` (session check, 10,000 different tokens) | 1,980 | 48 ms | 78 ms |
| `GET /` home page | 3,070 | 31 ms | 56 ms |
| `GET /descargas` | 2,150 | 45 ms | 78 ms |
| `GET /noticias/<slug>` | 1,710 | 55 ms | 103 ms |
| `POST /api/launcher/login` (Argon2, 64 connections) | 140 | 444 ms | 511 ms |
| All 10,000 launchers starting at once (session + update + news = 30,000 requests) | 3,330 | 3 ms | 206 ms |

The last scenario completes in about 9 seconds. Sign-in is deliberately expensive (password hashing) and tops out
around 140–150 per second on this machine regardless of thread-pool size; launchers only sign in once every 90 days,
so it is not on the hot path. Admin pages take 10–20 ms with 10,000 users. The process used about 460 MB of RAM
after the whole run.

To repeat the test (needs Docker for a throwaway database; **never** seed a real one):

```bash
docker run -d --name takumi-pg-bench -e POSTGRES_PASSWORD=bench -e POSTGRES_DB=takumi -p 55432:5432 postgres:17-alpine
export DATABASE_URL=postgres://postgres:bench@localhost:55432/takumi
pnpm build && PORT=3001 ORIGIN=http://localhost:3001 ADMIN_PASSWORD=benchadmin1 node build &
pnpm bench:seed                      # 10,000 users, sessions, posts, releases
pnpm bench:load http://localhost:3001
docker rm -f takumi-pg-bench
```

## Project structure

```
src/
  hooks.server.ts            # startup, shutdown, body size limit, session cookie and language → locals, security and
                             # robots headers
  hooks.ts                   # reroute: /en/… is served by the same routes
  params/legal.ts            # which paths are legal pages
  lib/
    i18n/                    # languages: es.ts, en.ts (UI texts), server-messages.ts (English for server messages)
    seo.ts                   # site name, indexable routes, schema.org data (safe for the browser)
    validation.ts            # shared rules: usernames, e-mails, passwords, slugs, version ordering
    downloads.ts, format.ts  # download links per platform; dates, sizes and labels
    components/              # Seo, Logo, cards, forms, cookie notice, Markdown editor, skin viewer, home page 3D scene
    server/
      db/schema.ts, db/index.ts   # tables; PostgreSQL (or PGlite in development) and the migrator
      auth.ts, guards.ts          # Argon2, web/launcher sessions, roles; page and API guards
      session-cookie.ts           # the only place that reads or writes the session cookie
      notice-cookie.ts            # remembers that the cookie notice was read
      two-factor/                 # TOTP, recovery codes, encrypted secrets
      rate-limit.ts               # sign-in, sign-up and two-factor limits (in memory, per process)
      content.ts, cache.ts        # published posts and releases, cached briefly in memory
      posts.ts, releases.ts, users.ts, account-deletion.ts, markdown.ts
      guides/                     # the guides, in Markdown: es/ and en/
      legal/                      # terms, privacy and cookie policy, in Markdown: es/ and en/
      instances/                  # private instances: storage, manifests and signing, access, Takumi Gate
      skins.ts, skin-*.ts, game-tokens.ts   # Takumi Skins
      bootstrap.ts                # migrations, first admin (development), periodic jobs
  routes/
    +page.svelte             # home
    noticias/, guias/, descargas/        # public pages
    [legal=legal]/           # /condiciones, /privacidad, /cookies
    robots.txt/, sitemap.xml/, noticias/rss.xml/
    registro/, login/, logout/, cuenta/  # accounts
    instancias/, i/[token]/  # private instances and invite links
    admin/                   # dashboard, news, releases, users
    api/                     # launcher, news, releases, health, gate, skins
drizzle/                     # SQL migrations (committed, applied on startup)
deploy/compose.prod.yml      # production Compose file (copied by hand to the VPS)
bench/                       # load test (throwaway database only)
docs/                        # launcher contract and deployment guide
```

## Security

- Passwords are hashed with Argon2id; unknown users take the same time to reject as wrong passwords.
- Two-step verification (TOTP) for every account, required for editors and admins. Secrets are encrypted with
  AES-256-GCM (`TOTP_ENCRYPTION_KEY`), recovery codes are hashed, and each code works once.
- Links sent by e-mail carry a 256-bit token stored only as its SHA-256, work once and stop working if the account's
  e-mail changes. Resetting the password signs out every session and does not skip two-step verification. The reset page
  answers the same whether or not the e-mail has an account.
- Session tokens are 256-bit random values; only their SHA-256 is stored. Web sessions last 30 days and launcher
  sessions 90 days, both renewed while in use.
- Cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production; SvelteKit rejects cross-site form posts. The
  session cookie is `__Host-takumi_session` on https, so no other site under the domain can plant one. It is never
  written on API responses or on files shared caches may keep (`sitemap.xml`, RSS…).
- Only necessary cookies are set (session, pending 2FA sign-in, notice already read), so the cookie notice informs and
  does not ask for consent. `/cookies` lists them.
- Signing in replaces the browser's previous session instead of leaving it open. Changing the password closes every
  other session. Suspending a user closes all of their sessions, launchers included.
- `?next=` redirects after sign-in only go to paths on this site (checked as the browser resolves them).
- Sign-up does not reveal whether an e-mail already has an account. While no administrator exists, the name and
  e-mail reserved for the first one (`ADMIN_USERNAME`, `ADMIN_EMAIL`) cannot be registered.
- The last active administrator cannot be demoted, suspended or deleted; the check locks the admin rows, so two admins
  acting on each other at once cannot both succeed.
- Markdown is sanitized before rendering. Images must be https; external links get `rel="noopener noreferrer"`;
  protocol-relative links are dropped. Cover, download and GitHub URLs must be https (http only for localhost).
- Responses carry a Content-Security-Policy (scripts only from the site, with a nonce for SvelteKit's own),
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict referrer policy, a Permissions-Policy and, on
  https, HSTS for this host (one year). Pages of signed-in users are `Cache-Control: private`.
- The release token is compared in constant time via SHA-256 digests. A published version keeps its installer:
  `POST /api/releases` with a different `download_url` or `sha256` for it answers `409`.
- Private instance manifests are signed with Ed25519 and checked by the launcher; files are only served to members.
- Only public pages can be indexed: every other route answers with `X-Robots-Tag: noindex`.

Found a vulnerability? See [SECURITY.md](SECURITY.md). Do not open a public issue.

Takumi Launcher is not an official Minecraft product and is not approved by or associated with Mojang or Microsoft.
