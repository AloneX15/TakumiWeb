# Takumi Launcher integration

How [Takumi Launcher](https://github.com/AloneX15/TakumiLauncher) and this website work together. Keep this document
in sync with `apps/launcher/src-tauri/src/session.rs` and `.github/workflows/release.yml` in the launcher repository.

```
                 ┌──────────────────── takumilabs.org (this repo) ─────────────────────┐
  Browser ──────▶│ /registro  /login  /cuenta  /descargas  /noticias  /guias            │
                 │ /instancias  /i/<token>  /admin                                      │
                 │                                                                      │
  Launcher ─────▶│ /api/launcher/*  (sign-in, session, instances, skins)    §1, §7, §8  │
  (Rust, Tauri)  │ GET /api/news   GET /api/releases/latest                 §2, §3      │
                 │                                                                      │
  Takumi Gate ──▶│ /api/gate/*      (event server key)                      §7          │
  Takumi Skins ─▶│ /api/skins/*     (game token)                            §8          │
                 │                                                                      │
  GitHub ───────▶│ POST /api/releases  (Bearer RELEASE_API_TOKEN)           §3          │
  Actions        └──────────────────────────────────────────────────────────────────────┘
```

The routes, methods and formats in this document are a contract: launchers and mods that are already published depend
on them. Change them only in a way old clients keep working with.

## 1. Accounts and sign-in

### What the user sees

1. On start the launcher shows a mandatory sign-in screen. Nothing else is reachable without a Takumi session.
2. **"¿No tienes cuenta? Regístrate"** opens `{web}/registro` in the browser. Accounts are only created on the
   website. A launcher shown in English can open `{web}/en/registro` and `{web}/en/cuenta`, the same pages in
   English. The API itself (paths and messages) has one language, Spanish, and never moves under `/en`.
3. The user signs in with their **username or e-mail** and password. Errors come from the server and are shown
   as-is (wrong password, suspended account with its reason, too many attempts…).
4. The sidebar shows the Takumi username (a link to `{web}/cuenta`) and a **"Cerrar sesión"** button.
5. The **"Iniciar sesión con Microsoft"** button only shows a "coming soon" notice in launcher 0.1.1. The next
   versions sign in with Microsoft in the player's browser; the Takumi session is still required.

The Takumi account is the launcher's own identity. It also names the player's **offline profile**: the launcher
creates exactly one, named after `user.username` (registration enforces the Minecraft name rules and usernames are
unique, case-insensitive), with the vanilla offline-mode UUID. Players cannot create other offline names. A Microsoft
(premium) account added in *Cuentas* takes priority and is selected by default. If an admin renames a user, the
launcher picks up the new name the next time it checks the session (`/api/launcher/me`).

### How it works

| Step | Launcher | Website |
| --- | --- | --- |
| Sign in | `POST /api/launcher/login` with `{ user, password, device, code? }` | Checks the password (and the two-factor code when the account has 2FA), creates a session of kind `launcher` (90 days) and returns a token |
| Store | Token → OS credential store (Windows Credential Manager, service `TakumiLauncher`, entry `takumi-session`). Public profile → `session.json` in the app data folder | — |
| Every start | `GET /api/launcher/me` with `Authorization: Bearer <token>` | Validates the token and renews it once less than half its lifetime remains |
| Token rejected (401) | Deletes the token and `session.json`, shows the sign-in screen | — |
| Server unreachable | Keeps the cached profile so the launcher still works offline | — |
| Sign out | `POST /api/launcher/logout` (best effort), then deletes the token and `session.json` | Deletes the session |

The password is never stored by the launcher. The token is never written to disk in plain text.

### Ways a launcher session ends

- The user presses "Cerrar sesión" in the launcher.
- The user closes it in **Mi cuenta → Sesiones abiertas** (each launcher shows as *Launcher* with its device label,
  e.g. `TakumiLauncher 0.2.0 (windows)`), or with "Cerrar las demás".
- The user changes their password (all other sessions are closed).
- An admin uses **Cerrar todas** / **Cerrar** on the user's page, resets the password with "Cerrar todas sus
  sesiones", suspends the account or deletes it.
- 90 days without use.

The launcher notices on its next start (or reload) and returns to the sign-in screen.

## 2. News in the launcher

The launcher has a **Noticias** tab that calls `GET /api/news?limit=20` and lists the published posts (category,
date, title, summary). Clicking a post opens its page on the website; "Abrir en la web" opens `/noticias`.

Write posts in **Admin → Noticias**. The *Resumen* field is what the launcher shows, so keep it short. Only posts
marked *Publicada* appear. Category labels: `news` → Noticia, `update` → Actualización, `blog` → Blog.

## 3. Launcher updates

### Update notice

On start, and at most every 30 minutes when its window regains focus, the launcher calls `GET /api/releases/latest`
(stable channel) and compares the version with its own (semver; pre-releases such as `1.0.0-beta.1` sort before
`1.0.0`). When the website has a newer one it asks the player to update, downloads the installer from `download_url`
(Windows) or the `dmg` / `appimage` entry of `assets`, installs it and opens again. The player can leave it for later:
a **"Nueva versión X"** box stays in the sidebar.

The installer must match the hash in `takumi-update.json`, a file of the GitHub release signed with the launcher's
release key. The website only says which version is the latest; it cannot change what gets installed. When that file is
missing or the launcher was installed from the `.deb`, the window opens the download in the browser instead. Details in
`docs/UPDATES.md` of the launcher repository.

Launchers 0.1.0 and 0.1.1 only show the sidebar box, which opens the download.

### Publishing a release (GitHub Actions)

The launcher repository has a `Release` workflow (`.github/workflows/release.yml`) that runs when a `v*` tag is
pushed:

1. Checks that the tag matches the version in `tauri.conf.json` and `Cargo.toml`.
2. Builds, in parallel: the Windows NSIS installer (`…_x64-setup.exe`), a universal macOS `.dmg` (Intel and Apple
   Silicon) and, on Ubuntu 22.04, a Linux AppImage and `.deb`. None of them is code-signed yet.
3. After the `release` environment is approved, signs the installers (`takumi-update.json`) and creates the GitHub release with every file. The **tag message** becomes the release notes (or GitHub
   generates them if the tag has no message). Tags with a `-` (e.g. `v0.3.0-beta.1`) are marked as pre-release.
4. Calls `POST {TAKUMI_WEB_URL}/api/releases` with the version, notes, the Windows installer (download URL, file
   name, size, SHA-256), the other files in `assets` and the release URL. Tags with a `-` go to the **beta** channel, others to **stable**.

To release version 0.2.0:

```bash
# in the launcher repo, after bumping the version in Cargo.toml ([workspace.package]) and tauri.conf.json
git tag -a v0.2.0 -m "- Inicio de sesión con cuenta Takumi
- Noticias dentro del launcher"
git push origin v0.2.0
```

Within a few minutes the version appears in `/descargas`, in **Admin → Versiones** (origin "GitHub Actions"), and
launchers on older versions offer to update.

**One-time setup** in the launcher repository → *Settings → Secrets and variables → Actions*:

| Secret | Value |
| --- | --- |
| `TAKUMI_WEB_URL` | `https://takumilabs.org` |
| `TAKUMI_RELEASE_TOKEN` | Same value as `RELEASE_API_TOKEN` on the web server |
| `TAKUMI_UPDATE_KEY` (in the `release` environment) | Private key that signs updates; without it nothing is published |

Without the first two the GitHub release is still created and the website step is skipped with a warning; the
release can then be added by hand in **Admin → Versiones → Nueva versión**.

Re-running the workflow for the same tag updates the existing release on the website instead of duplicating it, as
long as the installer is the same. Once a version is published its installer cannot be swapped through the API
(`409`): builds are not byte-for-byte reproducible, so a rebuilt installer needs a new version number. An editor can
still correct the link by hand in **Admin → Versiones**.

The release job runs in the GitHub environment `release`. Add required reviewers to it (*Settings → Environments →
release*) so that pushing a tag alone cannot publish an update to every launcher.

Unpublishing a release in the admin panel hides it from the downloads page and from the update check. Its GitHub
release is not touched.

## 4. API reference

All bodies are JSON. Errors always look like `{ "error": "Mensaje en español" }` and are meant to be shown to the
user.

### `POST /api/launcher/login`

```json
{ "user": "steve or steve@example.com", "password": "…", "device": "TakumiLauncher 0.2.0 (windows)", "code": "123456" }
```

`code` is optional: only accounts with two-factor authentication (2FA) need it. It is the 6-digit code from the
user's authenticator app or one of their single-use recovery codes (`xxxxx-xxxxx`).

| Status | Body |
| --- | --- |
| 200 | `{ "token": "…", "expires_at": "2027-02-13T00:00:00.000Z", "user": { "id", "username", "email", "role" } }` |
| 400 | Missing user or password |
| 401 | `Usuario o contraseña incorrectos.` |
| 401 | `{ "error": "Esta cuenta tiene activada la verificación en dos pasos…", "two_factor_required": true }`: right password, the account has 2FA and no `code` was sent |
| 401 | `{ "error": "El código de verificación no es correcto.", "two_factor_required": true }`: wrong or already used code |
| 403 | `Esta cuenta está suspendida. Motivo: …` |
| 403 | `Esta cuenta se va a eliminar y se borrará definitivamente el … Si quieres recuperarla, escribe al soporte técnico (…) antes de esa fecha.` (deletion requested; only after the password matched) |
| 429 | Too many attempts: 10 per 10 minutes per address and account, 50 per hour per account, 60 per 10 minutes per address; and 10 two-factor codes per 10 minutes per account |

**Two-factor authentication in the launcher.** When the response is `401` with `two_factor_required: true`, show a
field for the code (with a "use a recovery code" option) and send the same request again with `code`. Keep the
password in memory only for that retry. A code works once: do not retry automatically with the same one. Launchers
that do not know `code` just show the `error` message, which tells the user to update. Existing launcher sessions are
not affected when a user turns 2FA on. Editors and admins must have 2FA on to use their role on the website.

### `GET /api/launcher/me`

Header `Authorization: Bearer <token>`. `200 { "user": { … } }` or `401` when the token is missing, expired, revoked
or the user is suspended or has asked to delete their account.

### `POST /api/launcher/logout`

Header `Authorization: Bearer <token>`. Always `204`; it is idempotent.

### `GET /api/news?limit=10&category=news`

`limit` 1–50 (default 10); `category` is optional (`news`, `update`, `blog`). Cached for 60 seconds.

```json
{
  "posts": [
    {
      "slug": "nueva-version-0-2-0",
      "title": "Nueva versión 0.2.0",
      "excerpt": "Inicio de sesión con cuenta Takumi y noticias en el launcher.",
      "category": "update",
      "cover_url": null,
      "published_at": "2026-11-15T00:00:00.000Z",
      "url": "https://takumilabs.org/noticias/nueva-version-0-2-0"
    }
  ]
}
```

### `GET /api/releases/latest?channel=stable`

`channel=beta` returns the newest release of any channel. `404` when nothing is published. Cached for 60 seconds.

```json
{
  "version": "0.2.0",
  "channel": "stable",
  "notes": "- Inicio de sesión con cuenta Takumi\n- Noticias dentro del launcher",
  "published_at": "2026-11-15T00:00:00.000Z",
  "download_url": "https://takumilabs.org/descargas/0.2.0/descargar",
  "page_url": "https://takumilabs.org/descargas",
  "sha256": "…",
  "file_size": 4200000,
  "assets": [
    { "platform": "windows", "kind": "setup", "file_name": "TakumiLauncher_0.2.0_x64-setup.exe", "file_size": 4200000, "sha256": "…", "download_url": "https://takumilabs.org/descargas/0.2.0/descargar" },
    { "platform": "macos", "kind": "dmg", "file_name": "TakumiLauncher_0.2.0_universal.dmg", "file_size": 9800000, "sha256": "…", "download_url": "https://takumilabs.org/descargas/0.2.0/descargar/dmg" },
    { "platform": "linux", "kind": "appimage", "…": "…" },
    { "platform": "linux", "kind": "deb", "…": "…" }
  ]
}
```

`download_url`, `sha256` and `file_size` are the Windows installer (what launcher 0.1.0 reads). `assets` lists every
file of the release, Windows included, in the order Windows, macOS, Linux. Every `download_url` goes through the
website so the download is counted, then redirects to the GitHub asset.

### `POST /api/releases`

Header `Authorization: Bearer <RELEASE_API_TOKEN>`. Used by GitHub Actions; it creates the release or updates the
one with the same version.

```json
{
  "version": "0.2.0",
  "channel": "stable",
  "notes": "Markdown",
  "download_url": "https://github.com/AloneX15/TakumiLauncher/releases/download/v0.2.0/TakumiLauncher_0.2.0_x64-setup.exe",
  "file_name": "TakumiLauncher_0.2.0_x64-setup.exe",
  "file_size": 4200000,
  "sha256": "64 hex characters",
  "github_url": "https://github.com/AloneX15/TakumiLauncher/releases/tag/v0.2.0",
  "publish": true,
  "assets": [
    {
      "platform": "macos",
      "kind": "dmg",
      "file_name": "TakumiLauncher_0.2.0_universal.dmg",
      "download_url": "https://github.com/AloneX15/TakumiLauncher/releases/download/v0.2.0/TakumiLauncher_0.2.0_universal.dmg",
      "file_size": 9800000,
      "sha256": "64 hex characters"
    }
  ]
}
```

`download_url` and the fields next to it are the **Windows** installer. `assets` (optional, up to 10) are the other
files: `platform` is `windows`, `macos` or `linux`; `kind` (lowercase letters, digits and `-`; `setup` is reserved for
the main installer) names the file in its download URL, `/descargas/<version>/descargar/<kind>`. The workflow sends
`dmg`, `appimage` and `deb`. Files not listed are left alone, so a platform can be added to a published version.

Only `version` (`1.2.3` or `1.2.3-beta.1`; a leading `v` is accepted) and `download_url` are required. URLs must be
`https`. Answers `201` when created, `200` when updated, `400` for invalid data, `401` with a wrong token, `409` when
the version is already published with a different `download_url` or `sha256` (for the installer or any asset), and `503` when the server has no
`RELEASE_API_TOKEN`.

### `GET /api/health`

`200 { "ok": true }` or `503`.

## 5. Pointing the launcher at another server

The launcher picks the website URL in this order. It is used for the API calls and the links it opens
(registration, account, news, downloads).

1. `TAKUMI_WEB_URL` environment variable when the launcher starts
2. `TAKUMI_WEB_URL` when the launcher was **compiled** (the `Release` workflow sets it to the `TAKUMI_WEB_URL`
   secret, or `https://takumilabs.org` if the secret is missing)
3. `http://localhost:5173`, the `pnpm dev` server of this repo

Only `https://` URLs are accepted, plus plain `http://` to `localhost`, `127.0.0.1` or `[::1]`. Anything else is
ignored, because passwords and the session token are sent to this URL. The launcher can also only open `https` links,
or `http` links to this machine, in the browser.

So a local build of the launcher works against a local `pnpm dev` with no configuration. The dev server is pinned
to port 5173 (`strictPort`) for that reason. If it cannot be reached, the launcher asks you to start it with
`pnpm dev`.

```powershell
# Local launcher build against another server
$env:TAKUMI_WEB_URL = "https://staging.takumilabs.org"
cargo tauri dev
```

## 6. Shared rules

| Rule | Value |
| --- | --- |
| Username | 3–16 characters: letters, numbers, `_` (case-insensitive unique) |
| Password | 8–128 characters |
| E-mail | Stored lower-case, unique |
| Versions | Semver `MAJOR.MINOR.PATCH[-pre]`; pre-releases sort before the release |
| Web session | 30 days, renewed while in use |
| Launcher session | 90 days, renewed while in use |

## 7. Private instances

Event instances that only invited members can play. The organizer manages the whole game folder on the website;
the launcher keeps every member's copy identical to the published version.

### Roles

| Level | Role | Can do |
| --- | --- | --- |
| Site | `editor`, `admin` | Create private instances. An `admin` can also open and manage every instance (moderation) |
| Instance | `owner` | Everything, including deleting the instance and adding or removing managers/owners |
| Instance | `manager` | Files, members (plain members only), invite links, publishing |
| Instance | `member` | Download and play |

An instance always keeps at least one owner. Users without access get a 404 for its pages and API, so instance
ids cannot be probed.

### Members

- **Manually:** *Miembros → Añadir miembro* with a Takumi username or e-mail.
- **Invite link:** *Miembros → Enlace de invitación* creates `{web}/i/<token>` with a role, an optional use limit and an
  expiry. Only the SHA-256 of the token is stored, so the link is shown once. Opening it asks the user to sign in and
  confirm. The launcher's *Unirse con un enlace* accepts the same link through the API.
- Removing a member (or revoking a link) takes effect at once: the API stops serving the manifest and files.

### Files, drafts and publishing

- *Archivos* is a file manager for the instance's game folder: upload files or whole folders (drag and drop), create
  folders, rename/move, delete, download, and edit text files (`.json`, `.toml`, `.properties`, `.txt`…) in the
  browser. Paths are checked with the same rules as the launcher (`src/lib/instance-paths.ts`); executables
  (`.exe`, `.bat`…) are refused.
- Uploads stream to `STORAGE_DIR`, stored once per SHA-256. Each instance has a quota (4 GB by default) and files are
  limited to 512 MB.
- Changes go to a **draft**. *Publicar* writes a new numbered version: a manifest listing every file with its SHA-256,
  size and policy, signed with Ed25519 (`MANIFEST_SIGNING_KEY`). Members only ever see published versions.
- Per-file policy: **Sobrescribir** (`enforced`, default) keeps the file identical to the instance; **Solo si falta**
  (`default`, default for `options.txt`) is copied once so players keep their own settings.
- **Locked folders** (`mods/` by default; also `resourcepacks/`, `shaderpacks/`, `config/`, `datapacks/`): the launcher
  removes anything in them that is not in the manifest, so players cannot add their own mods.
- Each version records whether it needs a game restart (anything beyond resource packs changed) and a grace period;
  both are used by the in-game update notice (planned).

### In the launcher

- *Instancias → Instancias privadas* lists the instances the user belongs to, with *Descargar*, *Actualizar
  (obligatorio)* or *Jugar*.
- **Every launch updates first.** The launcher fetches the manifest, verifies its signature with the public key it was
  built with (`TAKUMI_MANIFEST_PUBKEY`), downloads missing or modified files (SHA-256 checked), deletes files the
  organizer removed and moves anything extra in locked folders to `instances/<id>/quarantine/`. An outdated version
  cannot be played, and a private instance cannot start offline.
- Private instances cannot be changed from the launcher: content install/remove/disable, *Abrir carpeta* and
  *Duplicar* are refused. Memory, Java and window settings stay editable.
- When the instance has a server address, the game joins it directly (quick play on 1.20+, `--server` before).
- **Encrypted storage (vault).** Enforced files under `mods/`, `resourcepacks/` and `shaderpacks/` are stored only
  encrypted (AES-256-GCM) in `instances/<id>/vault/objects/<sha256>.tkv`, with a per-member key from
  `/vault-key` that the launcher keeps in memory. They are decrypted into the game folder right before the game starts
  and deleted when it exits (and on the next start after a crash). Each decrypted `.jar`/`.zip` carries
  "copia de <usuario>" in its zip comment. The instance folder is hidden (hidden + system attributes on Windows).
- **Locked while playing.** Once the game reaches the title screen, Takumi Gate opens every mod jar and writes
  `.takumi/loaded.json`; the launcher then denies read access to `mods/` and `.fabric/processedMods/` (the jars Fabric
  extracts from other jars) for everybody. The running game keeps its open files; copying or listing them fails. Access
  is restored and everything deleted when the game exits. Without Takumi Gate in the instance there is no lock.
- **Join ticket.** Before starting, the launcher asks for a ticket for the Minecraft account and passes it to the game
  in `TAKUMI_GATE_TICKET`; the Takumi Gate mod presents it to the event server.
- **While playing.** The launcher checks `/status` every 30 s. A version that only changes resource packs is
  downloaded, decrypted and enabled in the running game. Any other version shows a notice in the launcher and in the
  game; *Reiniciar y actualizar* (or `/takumi reiniciar` in game) closes the game and starts it again updated.

### Takumi Gate (event server)

[Takumi Gate](https://github.com/AloneX15/TakumiGate) is a Fabric mod for the event server and the players (upload the
same jar to the instance's `mods/`). In *Ajustes → Servidor del evento* a manager generates a **server key**
(`tgk_…`, shown once, only its SHA-256 is stored; generating a new one revokes the old one) and pastes the shown
config into the server's `config/takumi_gate.json`. Then the server:

- asks every joining client for its ticket during login and checks it with `/api/gate/verify` against the profile
  Minecraft authenticated: non-members, expelled members (their tickets are deleted at once), other Minecraft accounts
  and players without Takumi Launcher are refused before entering the world;
- polls `/api/gate/status` and, for players on a version older than one that needs a restart, shows a title and chat
  notice, reminds them at 10, 5 and 1 minutes and disconnects them when the grace period ends.

Tickets last 12 hours and are bound to the Takumi user, the instance, the Minecraft account and the installed version.
Prefer `online-mode=true`: the ticket is then checked against the id Mojang authenticated. On offline-mode servers
(non-premium accounts) it is checked by name, so a stolen ticket would let someone join under that name.

### Checking the event server

In the instance form, the *Servidor del evento* field is checked as the organizer types (`GET /instancias/servidor`):

- **Server:** the website pings the address like the multiplayer list does (handshake + status, following
  `_minecraft._tcp` SRV records when there is no port) and shows version, players and latency, or why it failed. Only
  public addresses are pinged outside development, at most 30 checks a minute per user.
- **Takumi Gate:** every call of the event server's Gate to `/api/gate/status` or `/api/gate/verify` stores
  `gate_seen_at` and its version (user-agent `TakumiGate/<version>`). It polls every 30 s, so a contact in the last 3
  minutes means a server with this instance's key is running Takumi Gate. Forge/NeoForge servers that list their mods
  in the status are also checked for `takumi_gate`.

The Minecraft and loader version fields are selectors fed by `GET /instancias/versiones`, from the same sources as the
launcher (Mojang, Fabric and Quilt meta, Forge and NeoForge maven), cached for an hour. If a source cannot be reached
the field turns into a text box.

### Automatic Takumi Gate updates

Each Takumi Gate release publishes `takumi-gate.json` (one jar per loader and Minecraft version, with its SHA-256).
On start-up and every hour the website reads it (`instances/gate-updates.ts`) and, in every private instance that has a
`mods/takumi_gate-*.jar`:

- publishes a new signed version that is **the last published one with only that jar swapped**, with
  `restart_required = false` and no grace period: nobody is kicked, and players get it the next time they start the
  game. Unpublished draft changes and settings are never published by this;
- swaps the jar in the draft too, so the organizer's next publish does not bring the old one back (an instance never
  published only gets the draft updated);
- records it in the activity as *Takumi actualizó Takumi Gate* and in the release notes, with the link to the matching
  jar: the organizer still has to update the jar of the event server.

Jars are downloaded once, checked against the index (size and SHA-256) and stored like any other instance file. If the
download fails or does not match, nothing changes and it is retried the next hour. Instances whose loader and version
have no Gate build are left alone. `TAKUMI_GATE_INDEX_URL` points at another index (https, or http on this computer);
`TAKUMI_GATE_AUTO_UPDATE=false` turns it off.

### API

All need `Authorization: Bearer <launcher token>`.

| Endpoint | Result |
| --- | --- |
| `GET /api/launcher/instances` | `{ instances: [{ id, name, description, minecraft, loader, loader_version, server, version, role, image }] }`; `version` 0 = nothing published; `image` = SHA-256 of the cover image or null |
| `GET /api/launcher/instances/:id/image` | The cover image (PNG or JPEG, ≤ 2 MB). The launcher checks it against `image`, caches it in `private-images/<sha256>` and shows it as a `data:` URL. 404 when there is none |
| `GET /api/launcher/instances/:id/manifest` | `{ version, manifest, signature }`; `manifest` is the exact signed JSON text. 404 if not a member or nothing published |
| `GET /api/launcher/instances/:id/files/:sha256` | The file bytes, only for hashes in the latest published manifest |
| `POST /api/launcher/invites/:token/accept` | `{ instance_id, already_member }` or 400 `{ error }` |
| `GET /api/launcher/manifest-key` (no auth) | `{ public_key }`: raw Ed25519 key, base64. Used by local development builds only |
| `GET /api/launcher/instances/:id/status?since=<v>` | `{ version, restart_required, grace_minutes, notes, published_at }`; `restart_required` is true when a release after `v` changed anything but resource packs |
| `GET /api/launcher/instances/:id/vault-key` | `{ id, key }`: base64 AES-256 key of this member's vault (HMAC of the signing key, instance and user; never stored). `id` changes if the signing key changes |
| `POST /api/launcher/instances/:id/ticket` | Body `{ uuid, name, version }` → `{ ticket, expires_at }`. 400 for a bad account or a version that is not published |

Takumi Gate endpoints take `Authorization: Bearer <server key>` instead:

| Endpoint | Result |
| --- | --- |
| `POST /api/gate/verify` | Body `{ ticket, uuid }` (online-mode server) or `{ ticket, name }` (offline-mode server, where ids are derived from names) → `200 { ok: true, username, version, current_version, restart_required }`, `403 { ok: false, error }` (refuse the player with `error`), `401` unknown key |
| `GET /api/gate/status` | `{ instance, name, version, releases: [{ version, restart_required, grace_minutes, notes, published_at }] }`, newest first |

Manifest format (`format: 1`, keep in sync with `packages/manifest-system` in the launcher):

```json
{
  "format": 1, "instance": "<uuid>", "name": "Evento", "version": 3,
  "minecraft": "1.21.1", "loader": "fabric", "loader_version": null, "server": "play.example.com",
  "locked_dirs": ["mods"], "restart_required": true, "grace_minutes": 5,
  "published_at": "2026-11-15T12:00:00.000Z",
  "files": [{ "path": "mods/event.jar", "sha256": "…", "size": 12345, "policy": "enforced" }]
}
```

### Setting up the key

1. Generate `MANIFEST_SIGNING_KEY` (command in `.env.example`) and set it on the server. Keep it secret.
2. Read the public key from `GET /api/launcher/manifest-key` and store it as the `TAKUMI_MANIFEST_PUBKEY` secret of the
   launcher repository; the release workflow embeds it.
3. Changing the key later requires a new launcher release.

In development no key is needed: the website creates one in `./data/manifest-signing-key.der` and launcher builds
pointing at `localhost` fetch the public key.

### What this does not protect against

Files that run on the player's computer can always be copied by someone determined: while the game runs, the decrypted
mods are in the game folder (Fabric loads them from there) and in memory. The vault only protects them while the game
is closed, and the watermark says whose copy leaked unless someone strips the zip comment. Keep the valuable parts on
the server (server-side mods, plugins, datapacks). The vault key is derived from `MANIFEST_SIGNING_KEY`: changing that
key makes every launcher download the event files again.

## 8. Skins and capes (Takumi Skins)

Players upload a skin and a cape on the website (`/cuenta` → *Skin y capa*) or in the launcher (*Skins* view). The
**Takumi Skins** client mod shows them to everyone playing from Takumi Launcher, in any world or server. It is a
separate mod from Takumi Gate (which stays an event-only server/client mod).

### How it fits together

1. Takumi Launcher installs the `takumi_skins` jar that matches each instance's loader (Fabric/Quilt, Forge, NeoForge)
   and Minecraft version (for now 1.21.1 and 26.1–26.3, as listed in the `takumi-skins.json` index of each release).
   Vanilla instances and other versions get nothing. It is recommended when an instance is created (on by default;
   turning it off asks a second time) and can be changed in the instance settings; when off, the launcher removes the
   jar and passes no token. It is downloaded again on every launch when the release changed, so all instances update
   on their own.
2. Before starting the game it asks for a game token (`POST /api/launcher/skins-token`) and passes it in
   `TAKUMI_SKINS_TOKEN`, with the website URL in `TAKUMI_WEB_URL`. Never on the command line.
3. The mod batches the players it sees (`POST /api/skins/lookup`) and downloads textures by hash
   (`GET /api/skins/textures/<sha256>.png`), both with `Authorization: Bearer sktk_…`. Without a valid token the mod
   does nothing and the API answers 401: skins only work from Takumi Launcher.
4. After a change in the launcher, it writes `<game>/.takumi/skin.json` in running instances so the mod reloads at once;
   other players see it within 5 minutes (client cache) or after `/takumiskins recargar`.

### Who is who

The game only knows the profile (id + name) the server sent:

- **Offline ids** (UUID version 3) map to the Takumi user with that name, only when the id is exactly
  `UUID.nameUUIDFromBytes("OfflinePlayer:" + name)`. The launcher's offline profile uses that id and the Takumi
  username.
- **Premium ids** (version 4) map to the Takumi user that linked that Microsoft account: after a Microsoft sign-in the
  launcher sends the Minecraft access token to `POST /api/launcher/minecraft-accounts`; the website reads the profile
  from `api.minecraftservices.com` (the token is not stored). Linking again moves the account to the new user.
- Banned users and users being deleted are never returned.

### Images

Only PNG, at most 256 KB. Skins are 64×64 (64×32 legacy skins are converted to 64×64, as Minecraft does); capes are
64×32 or HD 128×64, 256×128, 512×256. Every image is decoded and re-encoded as plain RGBA, so metadata and extra chunks
never reach other players. Uploads are not reviewed: admins can take a skin or cape down in *Admin → Usuarios → user →
Skin y capa*.

### API

| Endpoint | Auth | Request | Response |
| --- | --- | --- | --- |
| `GET /api/launcher/skin` | Launcher session | — | `{ skin, model, cape }` (hashes or null; model `classic`/`slim`) |
| `PUT /api/launcher/skin?kind=skin\|cape[&model=]` | Launcher session | PNG body | `{ skin, model, cape }` · 400 invalid image · 413 too large · 429 (30 uploads/hour, web and launcher together) |
| `PATCH /api/launcher/skin` | Launcher session | `{ model }` | `{ skin, model, cape }` |
| `DELETE /api/launcher/skin?kind=skin\|cape` | Launcher session | — | `{ skin, model, cape }` |
| `POST /api/launcher/minecraft-accounts` | Launcher session | `{ access_token }` | `{ uuid, name }` · 400 Mojang rejected the token · 429 (20/hour) · 502 Mojang down |
| `POST /api/launcher/skins-token` | Launcher session | — | `{ token: "sktk_…", expires_at }` · 429 (60/hour) |
| `POST /api/skins/lookup` | Game token | `{ players: [{ uuid, name }] }` (≤ 64) | `{ profiles: { <uuid>: { skin, model, cape } \| null } }` · 429 (240/min per token) |
| `GET /api/skins/textures/<sha256>.png` | Game token, launcher session or web cookie | — | PNG, `cache-control: private, max-age=31536000, immutable` · 404 when nobody wears it |

The website uses the same skin endpoints at `/cuenta/skin` with its cookie session.

Game tokens last 7 days, never longer than the launcher session that issued them, and are deleted with it: signing out,
changing the password, a ban or deleting the account revokes them. Only their SHA-256 is stored.

### Orphan images

Every upload is a new blob (the store is shared with private instance files), so the periodic purge (every 6 hours,
`purgeOrphanTextures`) deletes skin and cape images nobody wears any more: replaced, removed, taken down by an admin or
left by a deleted account. Only blobs recorded in `skin_textures` are candidates, never before 24 hours after their last
upload, and a blob that an instance file, an instance release manifest or a launcher release also uses is kept. Uploads
and the purge take the same per-hash lock, so an upload of the same image can never lose its blob.

An image nobody wears already answers 404 before it is purged (so removals and take-downs are immediate): a client
that still has the old hash from a recent lookup keeps the player's normal skin until its next lookup (at most 5
minutes) brings the new one. Their own cache
(`<game>/.takumi/skins/`) is pruned with the same rule by the mod at start-up and by the launcher before each launch:
images unused for 30 days (the mod updates the file's modification time on each use) and `.tmp` files older than an hour.

### Limits

- Players see Takumi skins only when they play with the mod, from Takumi Launcher. Other clients see the player's normal
  skin; nothing is signed on the server.
- On an offline-mode server anyone can join with any name, so they also get that name's Takumi skin, as with any
  offline-mode skin system.
