import { BlockList, isIP, Socket } from 'node:net';
import { lookup, resolveSrv } from 'node:dns/promises';

/**
 * Checks a Minecraft server the way the multiplayer list does (Server List Ping: handshake + status request), so the
 * instance settings can tell an organizer whether the event server is on before players try to join.
 *
 * The website opens the connection, so only public addresses are allowed (outside development): it must not become a
 * way to probe the website's own network. Only the status protocol is spoken and at most 64 KB are read.
 */

const DEFAULT_PORT = 25565;
const TIMEOUT_MS = 5000;
const MAX_RESPONSE = 64 * 1024;
const ADDRESS = /^([A-Za-z0-9](?:[A-Za-z0-9.-]{0,252}))(?::(\d{1,5}))?$/;

export type ServerStatus =
  | {
      online: true;
      host: string;
      port: number;
      latencyMs: number;
      version: string;
      protocol: number;
      players: { online: number; max: number };
      motd: string;
      /** True/false when the server lists its mods (Forge/NeoForge), null when it does not say. */
      gateInModList: boolean | null;
    }
  | { online: false; error: string };

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

/** Whether the website may connect to this IP (no loopback, private, link-local, multicast…). */
export function isPublicIp(ip: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return isPublicIp(mapped[1]);
  const family = isIP(ip);
  if (!family) return false;
  return !blocked.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export function parseAddress(raw: string) {
  const match = ADDRESS.exec(raw.trim());
  if (!match) return null;
  const port = match[2] ? Number(match[2]) : null;
  if (port !== null && (port < 1 || port > 65535)) return null;
  return { host: match[1].toLowerCase(), port };
}

// ─── Protocol ─────────────────────────────────────────────────────────────────

export function writeVarInt(value: number) {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (v !== 0);
  return Buffer.from(bytes);
}

/** Value and length of the VarInt at `offset`, or null when more bytes are needed. Throws when it is too long. */
export function readVarInt(buffer: Buffer, offset = 0): { value: number; size: number } | null {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buffer.length) return null;
    const byte = buffer[offset + i];
    value |= (byte & 0x7f) << (7 * i);
    if ((byte & 0x80) === 0) return { value: value | 0, size: i + 1 };
  }
  throw new Error('VarInt demasiado largo');
}

function packet(id: number, ...fields: Buffer[]) {
  const body = Buffer.concat([writeVarInt(id), ...fields]);
  return Buffer.concat([writeVarInt(body.length), body]);
}

function mcString(value: string) {
  const bytes = Buffer.from(value, 'utf8');
  return Buffer.concat([writeVarInt(bytes.length), bytes]);
}

/** Handshake (next state: status) followed by the status request. */
export function statusRequest(host: string, port: number) {
  const portBytes = Buffer.alloc(2);
  portBytes.writeUInt16BE(port);
  // -1: "any protocol", servers answer with their own version.
  return Buffer.concat([packet(0x00, writeVarInt(-1), mcString(host), portBytes, writeVarInt(1)), packet(0x00)]);
}

/** The JSON of a complete status response in `buffer`, or null while it is incomplete. */
export function parseStatusResponse(buffer: Buffer): string | null {
  const length = readVarInt(buffer);
  if (!length) return null;
  if (length.value < 1 || length.value > MAX_RESPONSE) throw new Error('Respuesta de estado no válida');
  // The packet id comes right after the length: anything but 0x00 is not Minecraft (an HTTP server, for instance),
  // so fail now instead of waiting for bytes that will never come.
  if (buffer.length > length.size && buffer[length.size] !== 0x00) throw new Error('No es una respuesta de estado de Minecraft');
  if (buffer.length < length.size + length.value) return null;
  const body = buffer.subarray(length.size, length.size + length.value);
  const id = readVarInt(body);
  if (!id || id.value !== 0x00) throw new Error('No es una respuesta de estado de Minecraft');
  const text = readVarInt(body, id.size);
  if (!text || id.size + text.size + text.value > body.length) throw new Error('Respuesta de estado incompleta');
  return body.subarray(id.size + text.size, id.size + text.size + text.value).toString('utf8');
}

/** Plain text of a status description (string, or chat component with `text` and `extra`). */
export function motdText(description: unknown): string {
  if (typeof description === 'string') return description.replace(/§./g, '');
  if (!description || typeof description !== 'object') return '';
  const node = description as { text?: unknown; extra?: unknown[] };
  const own = typeof node.text === 'string' ? node.text : '';
  const extra = Array.isArray(node.extra) ? node.extra.map(motdText).join('') : '';
  return (own + extra).replace(/§./g, '');
}

/** Whether the mod list a Forge/NeoForge server publishes includes Takumi Gate; null when there is none. */
export function gateInModList(status: Record<string, unknown>): boolean | null {
  const forge = status.forgeData as { mods?: { modId?: string; modid?: string }[] } | undefined;
  const legacy = status.modinfo as { modList?: { modid?: string }[] } | undefined;
  const mods = forge?.mods ?? legacy?.modList;
  if (!Array.isArray(mods) || mods.length === 0) return null;
  return mods.some((m) => (m as { modId?: string }).modId === 'takumi_gate' || m.modid === 'takumi_gate');
}

function exchange(ip: string, host: string, port: number): Promise<{ json: string; latencyMs: number }> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    let received = Buffer.alloc(0);
    let started = 0;
    const done = (error: Error | null, value?: { json: string; latencyMs: number }) => {
      socket.destroy();
      if (error) reject(error);
      else resolve(value!);
    };
    socket.setTimeout(TIMEOUT_MS, () => done(new Error('timeout')));
    socket.once('error', (error) => done(error));
    socket.once('close', () => done(new Error('closed')));
    socket.connect(port, ip, () => {
      started = Date.now();
      socket.write(statusRequest(host, port));
    });
    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      if (received.length > MAX_RESPONSE + 8) return done(new Error('Respuesta demasiado grande'));
      try {
        const json = parseStatusResponse(received);
        if (json !== null) done(null, { json, latencyMs: Date.now() - started });
      } catch (error) {
        done(error as Error);
      }
    });
  });
}

async function resolveTarget(host: string, port: number | null) {
  let target = host;
  let targetPort = port ?? DEFAULT_PORT;
  // Like the game: without a port, a _minecraft._tcp SRV record may point elsewhere.
  if (port === null && !isIP(host)) {
    try {
      const [srv] = await resolveSrv(`_minecraft._tcp.${host}`);
      if (srv) {
        target = srv.name;
        targetPort = srv.port;
      }
    } catch {
      // No SRV record: host and default port.
    }
  }
  const ip = isIP(target) ? target : (await lookup(target)).address;
  return { ip, port: targetPort };
}

function explain(error: unknown) {
  const code = (error as { code?: string }).code;
  const message = error instanceof Error ? error.message : '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'Ese dominio no existe o no se puede resolver.';
  if (code === 'ECONNREFUSED') return 'El servidor rechaza la conexión: está apagado o el puerto no es ese.';
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return 'No se puede llegar a esa dirección.';
  if (message === 'timeout') return 'El servidor no responde (tiempo agotado). ¿Está encendido y el puerto abierto?';
  if (message === 'closed') return 'El servidor cerró la conexión sin responder como un servidor de Minecraft.';
  return 'La respuesta no es la de un servidor de Minecraft.';
}

/** Pings the server. `allowPrivate` lets development and tests reach local servers. */
export async function checkServer(address: string, options: { allowPrivate?: boolean } = {}): Promise<ServerStatus> {
  const parsed = parseAddress(address);
  if (!parsed) return { online: false, error: 'Dirección no válida (host o host:puerto).' };
  let target: { ip: string; port: number };
  try {
    target = await resolveTarget(parsed.host, parsed.port);
  } catch (error) {
    return { online: false, error: explain(error) };
  }
  if (!options.allowPrivate && !isPublicIp(target.ip)) {
    return { online: false, error: 'Esa dirección es de una red privada: la web solo comprueba servidores públicos.' };
  }
  try {
    const { json, latencyMs } = await exchange(target.ip, parsed.host, target.port);
    const status = JSON.parse(json) as Record<string, unknown>;
    const version = (status.version ?? {}) as { name?: unknown; protocol?: unknown };
    const players = (status.players ?? {}) as { online?: unknown; max?: unknown };
    return {
      online: true,
      host: parsed.host,
      port: target.port,
      latencyMs,
      version: typeof version.name === 'string' ? version.name.replace(/§./g, '').slice(0, 64) : '',
      protocol: typeof version.protocol === 'number' ? version.protocol : -1,
      players: {
        online: typeof players.online === 'number' ? players.online : 0,
        max: typeof players.max === 'number' ? players.max : 0,
      },
      motd: motdText(status.description).slice(0, 200),
      gateInModList: gateInModList(status),
    };
  } catch (error) {
    return { online: false, error: explain(error) };
  }
}
