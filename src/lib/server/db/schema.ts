import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['user', 'editor', 'admin']);
export const postCategoryEnum = pgEnum('post_category', ['news', 'update', 'blog']);
export const releaseChannelEnum = pgEnum('release_channel', ['stable', 'beta']);
export const releasePlatformEnum = pgEnum('release_platform', ['windows', 'macos', 'linux']);
export const sessionKindEnum = pgEnum('session_kind', ['web', 'launcher']);
export const loaderEnum = pgEnum('mod_loader', ['vanilla', 'fabric', 'forge', 'neoforge', 'quilt']);
export const instanceRoleEnum = pgEnum('instance_role', ['owner', 'manager', 'member']);
export const filePolicyEnum = pgEnum('file_policy', ['enforced', 'default']);
export const emailTokenPurposeEnum = pgEnum('email_token_purpose', ['verify_email', 'reset_password']);

export type EmailTokenPurpose = (typeof emailTokenPurposeEnum.enumValues)[number];
export type Role = (typeof roleEnum.enumValues)[number];
export type PostCategory = (typeof postCategoryEnum.enumValues)[number];
export type ReleaseChannel = (typeof releaseChannelEnum.enumValues)[number];
export type ReleasePlatform = (typeof releasePlatformEnum.enumValues)[number];
export type SessionKind = (typeof sessionKindEnum.enumValues)[number];
export type ModLoader = (typeof loaderEnum.enumValues)[number];
export type InstanceRole = (typeof instanceRoleEnum.enumValues)[number];
export type FilePolicy = (typeof filePolicyEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    username: varchar('username', { length: 16 }).notNull(),
    /** Always stored lower-cased. */
    email: varchar('email', { length: 254 }).notNull(),
    /** When the user proved the current address is theirs. Null = not proven; it does not limit the account. */
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    passwordHash: text('password_hash').notNull(),
    role: roleEnum('role').notNull().default('user'),
    bannedAt: timestamp('banned_at', { withTimezone: true }),
    banReason: text('ban_reason'),
    /**
     * Set when the user asks to delete their account. The account is locked at once and erased
     * `DELETION_GRACE_DAYS` later; until then support can restore it.
     */
    deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    /**
     * Two-factor authentication (TOTP). The secret is encrypted (see two-factor/secret-box.ts). A secret without
     * `totpEnabledAt` is a setup the user has not confirmed yet.
     */
    totpSecret: text('totp_secret'),
    totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
    /** Last 30-second step accepted, so a code cannot be used twice. */
    totpLastStep: bigint('totp_last_step', { mode: 'number' }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('users_username_lower_idx').on(sql`lower(${t.username})`),
    uniqueIndex('users_email_idx').on(t.email),
  ],
);

/** Web cookies and launcher tokens. The id is the SHA-256 of the token; the token itself is never stored. */
export const sessions = pgTable(
  'sessions',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: sessionKindEnum('kind').notNull(),
    label: text('label'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/** Single-use recovery codes for two-factor authentication. Only their SHA-256 is stored. */
export const recoveryCodes = pgTable(
  'recovery_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('recovery_codes_user_idx').on(t.userId)],
);

/**
 * A sign-in whose password was right and still needs the second factor. The id is the SHA-256 of the token kept
 * in the browser cookie; it lasts a few minutes and allows a few attempts.
 */
export const loginChallenges = pgTable(
  'login_challenges',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('login_challenges_user_idx').on(t.userId)],
);

/** Links sent by e-mail (confirm the address, reset the password). The id is the SHA-256 of the token in the link. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: emailTokenPurposeEnum('purpose').notNull(),
    /** The address it was sent to: the link stops working if the account changes its e-mail. */
    email: varchar('email', { length: 254 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index('email_tokens_user_idx').on(t.userId)],
);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 120 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    excerpt: varchar('excerpt', { length: 300 }).notNull().default(''),
    body: text('body').notNull().default(''),
    category: postCategoryEnum('category').notNull().default('news'),
    coverUrl: text('cover_url'),
    /** Null while it is a draft. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [uniqueIndex('posts_slug_idx').on(t.slug), index('posts_published_idx').on(t.publishedAt)],
);

export const releases = pgTable(
  'releases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    version: varchar('version', { length: 40 }).notNull(),
    channel: releaseChannelEnum('channel').notNull().default('stable'),
    notes: text('notes').notNull().default(''),
    downloadUrl: text('download_url').notNull(),
    fileName: text('file_name'),
    fileSize: bigint('file_size', { mode: 'number' }),
    sha256: varchar('sha256', { length: 64 }),
    githubUrl: text('github_url'),
    downloads: integer('downloads').notNull().default(0),
    /** Null while it is a draft. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('releases_version_idx').on(t.version)],
);

/**
 * Installers of a release besides the main one. The `releases` row keeps the Windows installer (what launchers
 * already published know); macOS and Linux builds are here, one row per kind of file (`dmg`, `appimage`, `deb`…).
 */
export const releaseAssets = pgTable(
  'release_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    releaseId: uuid('release_id')
      .notNull()
      .references(() => releases.id, { onDelete: 'cascade' }),
    platform: releasePlatformEnum('platform').notNull(),
    /** Kind of file, also used in its download URL: /descargas/<version>/descargar/<kind>. */
    kind: varchar('kind', { length: 20 }).notNull(),
    fileName: text('file_name').notNull(),
    downloadUrl: text('download_url').notNull(),
    fileSize: bigint('file_size', { mode: 'number' }),
    sha256: varchar('sha256', { length: 64 }),
    downloads: integer('downloads').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('release_assets_kind_idx').on(t.releaseId, t.kind)],
);

/** A private instance (event) whose game folder is managed from the website. */
export const privateInstances = pgTable('private_instances', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 60 }).notNull(),
  description: varchar('description', { length: 500 }).notNull().default(''),
  minecraftVersion: varchar('minecraft_version', { length: 32 }).notNull(),
  loader: loaderEnum('loader').notNull().default('fabric'),
  /** Null = latest stable loader for that Minecraft version. */
  loaderVersion: varchar('loader_version', { length: 64 }),
  /** host[:port] the launcher connects to directly. */
  serverAddress: varchar('server_address', { length: 255 }),
  /** Folders where the launcher removes any file that is not in the manifest. */
  lockedDirs: text('locked_dirs').array().notNull().default(sql`ARRAY['mods']::text[]`),
  /** Highest published version; 0 while nothing has been published. */
  currentVersion: integer('current_version').notNull().default(0),
  /** The draft changed since the last publish. */
  dirty: boolean('dirty').notNull().default(false),
  quotaBytes: bigint('quota_bytes', { mode: 'number' }).notNull().default(4 * 1024 * 1024 * 1024),
  /** SHA-256 of the Takumi Gate server key (the key itself is shown once). Null = no Gate server configured. */
  gateKeyHash: varchar('gate_key_hash', { length: 64 }).unique(),
  /** Last characters of the server key, so organizers can tell keys apart. */
  gateKeyHint: varchar('gate_key_hint', { length: 8 }),
  /** Last time the event server's Takumi Gate called the website with this instance's key (it polls every 30 s). */
  gateSeenAt: timestamp('gate_seen_at', { withTimezone: true }),
  /** Takumi Gate version that server reported (its user-agent), e.g. "0.1.0". */
  gateSeenVersion: varchar('gate_seen_version', { length: 40 }),
  /** Cover image shown on the website and in the launcher (blob store, already cleaned). Null = none. */
  imageSha: varchar('image_sha', { length: 64 }),
  /** `image/png` or `image/jpeg`. */
  imageType: varchar('image_type', { length: 16 }),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const instanceMembers = pgTable(
  'instance_members',
  {
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: instanceRoleEnum('role').notNull().default('member'),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.instanceId, t.userId] }), index('instance_members_user_idx').on(t.userId)],
);

/** Invitation links. The id is the SHA-256 of the token; the token itself is never stored. */
export const instanceInvites = pgTable(
  'instance_invites',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    role: instanceRoleEnum('role').notNull().default('member'),
    /** Null = unlimited. */
    maxUses: integer('max_uses'),
    uses: integer('uses').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [index('instance_invites_instance_idx').on(t.instanceId)],
);

/** The draft: the game folder as it will be published next. File bodies live in blob storage by SHA-256. */
export const instanceFiles = pgTable(
  'instance_files',
  {
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    path: varchar('path', { length: 512 }).notNull(),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    size: bigint('size', { mode: 'number' }).notNull(),
    policy: filePolicyEnum('policy').notNull().default('enforced'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.instanceId, t.path] })],
);

/** Published, signed manifests. Old ones are kept as history. */
export const instanceReleases = pgTable(
  'instance_releases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    /** Exact JSON text that was signed. */
    manifest: text('manifest').notNull(),
    /** Base64 Ed25519 signature of `manifest`. */
    signature: text('signature').notNull(),
    restartRequired: boolean('restart_required').notNull(),
    graceMinutes: integer('grace_minutes').notNull().default(5),
    notes: varchar('notes', { length: 500 }).notNull().default(''),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [uniqueIndex('instance_releases_version_idx').on(t.instanceId, t.version)],
);

/**
 * Join tickets: the launcher asks for one before starting a private instance and hands it to the game; the
 * Takumi Gate server mod checks it with /api/gate/verify. Bound to the Minecraft account, so a copied ticket
 * is useless on an online-mode server. The id is the SHA-256 of the ticket.
 */
export const instanceTickets = pgTable(
  'instance_tickets',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Minecraft profile id without dashes, lowercase. */
    mcUuid: varchar('mc_uuid', { length: 32 }).notNull(),
    mcName: varchar('mc_name', { length: 16 }).notNull(),
    /** Manifest version the launcher installed before launching. */
    version: integer('version').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('instance_tickets_expires_idx').on(t.expiresAt), index('instance_tickets_user_idx').on(t.instanceId, t.userId)],
);

export const instanceAudit = pgTable(
  'instance_audit',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    instanceId: uuid('instance_id')
      .notNull()
      .references(() => privateInstances.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 40 }).notNull(),
    detail: varchar('detail', { length: 600 }).notNull().default(''),
    ...timestamps,
  },
  (t) => [index('instance_audit_instance_idx').on(t.instanceId, t.createdAt)],
);

export const skinModelEnum = pgEnum('skin_model', ['classic', 'slim']);
export type SkinModel = (typeof skinModelEnum.enumValues)[number];

/**
 * Premium Minecraft accounts linked to a Takumi user. The launcher proves ownership with the account's
 * Minecraft access token (checked against Mojang), so nobody can claim someone else's profile id.
 */
export const minecraftAccounts = pgTable(
  'minecraft_accounts',
  {
    /** Profile id without dashes, lowercase. */
    uuid: varchar('uuid', { length: 32 }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 16 }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('minecraft_accounts_user_idx').on(t.userId)],
);

/**
 * The skin and cape the Takumi Skins mod shows for this user. Both images live in the blob store, already
 * validated and re-encoded; a null sha keeps the player's own skin or cape.
 */
export const userSkins = pgTable(
  'user_skins',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    skinSha: varchar('skin_sha', { length: 64 }),
    model: skinModelEnum('model').notNull().default('classic'),
    capeSha: varchar('cape_sha', { length: 64 }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_skins_skin_idx').on(t.skinSha), index('user_skins_cape_idx').on(t.capeSha)],
);

/**
 * Every image ever stored as a skin or cape. The blob store also holds private instance files, so only blobs listed
 * here are candidates for the orphan clean-up (`purgeOrphanTextures`), and only once nobody wears them.
 */
export const skinTextures = pgTable(
  'skin_textures',
  {
    sha256: varchar('sha256', { length: 64 }).primaryKey(),
    /** Last time someone uploaded these exact bytes; recent uploads are never purged. */
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('skin_textures_uploaded_idx').on(t.uploadedAt)],
);

/**
 * Short-lived tokens Takumi Launcher hands to the game (TAKUMI_SKINS_TOKEN) so the Takumi Skins mod can use the skin
 * API. Tied to the launcher session that issued them: signing out, a password change, a ban or deleting the account
 * removes the session and with it every game token. The id is the SHA-256 of the token.
 */
export const gameTokens = pgTable(
  'game_tokens',
  {
    id: varchar('id', { length: 64 }).primaryKey(),
    sessionId: varchar('session_id', { length: 64 })
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('game_tokens_session_idx').on(t.sessionId), index('game_tokens_expires_idx').on(t.expiresAt)],
);

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Release = typeof releases.$inferSelect;
export type ReleaseAsset = typeof releaseAssets.$inferSelect;
export type PrivateInstance = typeof privateInstances.$inferSelect;
export type InstanceFile = typeof instanceFiles.$inferSelect;
export type InstanceInvite = typeof instanceInvites.$inferSelect;
export type UserSkin = typeof userSkins.$inferSelect;
