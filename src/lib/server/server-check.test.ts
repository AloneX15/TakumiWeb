import { createServer, type Server } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('./db', () => ({ db: {} }));

const { checkServer, gateInModList, isPublicIp, motdText, parseAddress, parseStatusResponse, readVarInt, statusRequest, writeVarInt } =
  await import('./server-check');
const { compareVersions, neoforgePrefix } = await import('./game-versions');
const { gateConnection, GATE_SEEN_WINDOW_MS } = await import('./instances/gate');

/** A Minecraft server that answers the status request with `status` (or misbehaves). */
function fakeServer(reply: (request: Buffer) => Buffer | null): Promise<{ server: Server; port: number; requests: Buffer[] }> {
  const requests: Buffer[] = [];
  return new Promise((resolve) => {
    const server = createServer((socket) => {
      socket.on('data', (data) => {
        requests.push(data);
        const answer = reply(data);
        if (answer) socket.write(answer);
        else socket.destroy();
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: (server.address() as { port: number }).port, requests }));
  });
}

function statusPacket(json: object) {
  const text = Buffer.from(JSON.stringify(json), 'utf8');
  const body = Buffer.concat([writeVarInt(0), writeVarInt(text.length), text]);
  return Buffer.concat([writeVarInt(body.length), body]);
}

let open: Server | null = null;
afterEach(() => {
  open?.close();
  open = null;
});

describe('protocol', () => {
  it('encodes and decodes VarInts like Minecraft', () => {
    for (const value of [0, 1, 127, 128, 255, 25565, 2097151, 2147483647, -1]) {
      const encoded = writeVarInt(value);
      expect(readVarInt(encoded)).toEqual({ value, size: encoded.length });
    }
    expect(writeVarInt(-1)).toEqual(Buffer.from([0xff, 0xff, 0xff, 0xff, 0x0f]));
    expect(readVarInt(Buffer.from([0x80]))).toBeNull();
  });

  it('sends a status handshake for the host and port', () => {
    const request = statusRequest('mc.example.com', 25565);
    expect(request.includes(Buffer.from('mc.example.com'))).toBe(true);
    expect(request.subarray(-2)).toEqual(Buffer.from([0x01, 0x00])); // the empty status request
  });

  it('waits for the whole response and rejects other packets', () => {
    const full = statusPacket({ version: { name: '1.21.1' } });
    expect(parseStatusResponse(full.subarray(0, 5))).toBeNull();
    expect(JSON.parse(parseStatusResponse(full)!).version.name).toBe('1.21.1');
    const login = Buffer.concat([writeVarInt(2), writeVarInt(1), writeVarInt(0)]);
    expect(() => parseStatusResponse(login)).toThrow();
  });

  it('reads the MOTD and the Forge mod list', () => {
    expect(motdText({ text: '§aEvento ', extra: [{ text: 'Halloween' }, 'x'] })).toBe('Evento Halloweenx');
    expect(gateInModList({ forgeData: { mods: [{ modId: 'forge' }, { modId: 'takumi_gate' }] } })).toBe(true);
    expect(gateInModList({ forgeData: { mods: [{ modId: 'forge' }] } })).toBe(false);
    expect(gateInModList({ version: {} })).toBeNull();
  });
});

describe('addresses', () => {
  it('parses host and optional port', () => {
    expect(parseAddress('Evento.Ejemplo.com:25570')).toEqual({ host: 'evento.ejemplo.com', port: 25570 });
    expect(parseAddress('play.example.net')).toEqual({ host: 'play.example.net', port: null });
    expect(parseAddress('host:99999')).toBeNull();
    expect(parseAddress('http://x')).toBeNull();
  });

  it('only allows public IPs', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.10', '172.20.0.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1', '0.0.0.0']) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
    for (const ip of ['8.8.8.8', '51.79.1.2', '2001:4860:4860::8888']) expect(isPublicIp(ip), ip).toBe(true);
  });
});

describe('checkServer', () => {
  it('reports an online server with its version and players', async () => {
    const fake = await fakeServer(() =>
      statusPacket({
        version: { name: 'Paper 1.21.1', protocol: 767 },
        players: { online: 3, max: 20 },
        description: { text: 'Evento' },
        forgeData: { mods: [{ modId: 'takumi_gate' }] },
      }),
    );
    open = fake.server;
    const status = await checkServer(`127.0.0.1:${fake.port}`, { allowPrivate: true });
    expect(status).toMatchObject({
      online: true,
      version: 'Paper 1.21.1',
      protocol: 767,
      players: { online: 3, max: 20 },
      motd: 'Evento',
      gateInModList: true,
    });
    expect(fake.requests[0].includes(Buffer.from('127.0.0.1'))).toBe(true);
  });

  it('refuses private addresses unless allowed (development)', async () => {
    const status = await checkServer('127.0.0.1:25565');
    expect(status).toEqual({ online: false, error: expect.stringContaining('red privada') });
  });

  // Windows takes about 2 s to report a refused connection, even on this computer.
  it('explains a closed port', { timeout: 15_000 }, async () => {
    const closed = await fakeServer(() => null);
    const port = closed.port;
    closed.server.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(await checkServer(`127.0.0.1:${port}`, { allowPrivate: true })).toEqual({
      online: false,
      error: expect.stringContaining('rechaza'),
    });
  });

  it('recognises at once something that is not a Minecraft server', async () => {
    const http = await fakeServer(() => Buffer.from('HTTP/1.1 400 Bad Request\r\n\r\n'));
    open = http.server;
    const started = Date.now();
    const status = await checkServer(`127.0.0.1:${http.port}`, { allowPrivate: true });
    expect(status).toEqual({ online: false, error: expect.stringContaining('no es la de un servidor de Minecraft') });
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('versions and Gate', () => {
  it('maps Minecraft versions to NeoForge build prefixes like the launcher', () => {
    expect(neoforgePrefix('1.21.1')).toBe('21.1.');
    expect(neoforgePrefix('1.21')).toBe('21.0.');
    expect(neoforgePrefix('26.1')).toBe('26.1.0.');
    expect(neoforgePrefix('26.1.2')).toBe('26.1.2.');
    expect(neoforgePrefix('24w14a')).toBeNull();
  });

  it('sorts loader versions newest first, pre-releases below their release', () => {
    const list = ['0.20.0-beta.9', '0.24.0', '0.9.1', '0.24.0-beta.2', '0.24.0-beta.10', '0.23.1'];
    expect(list.sort((a, b) => compareVersions(b, a))).toEqual([
      '0.24.0',
      '0.24.0-beta.10',
      '0.24.0-beta.2',
      '0.23.1',
      '0.20.0-beta.9',
      '0.9.1',
    ]);
  });

  it('says whether the event server’s Takumi Gate is connected', () => {
    const now = Date.parse('2026-11-22T12:00:00Z');
    const base = { gateKeyHash: 'x', gateSeenVersion: '0.1.0' };
    expect(gateConnection({ ...base, gateKeyHash: null, gateSeenAt: null }, now)).toEqual({ state: 'no-key' });
    expect(gateConnection({ ...base, gateSeenAt: null }, now)).toEqual({ state: 'never' });
    expect(gateConnection({ ...base, gateSeenAt: new Date(now - 30_000) }, now).state).toBe('connected');
    expect(gateConnection({ ...base, gateSeenAt: new Date(now - GATE_SEEN_WINDOW_MS - 1) }, now).state).toBe('stale');
  });
});
