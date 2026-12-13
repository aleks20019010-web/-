import express from 'express';
import dgram from 'dgram';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface DiscoveredJellyfinServer {
  id: string;
  name: string;
  address: string;
  version?: string;
  source: 'udp' | 'probe';
}

function getBroadcastAddresses(): string[] {
  const addresses = new Set<string>(['255.255.255.255']);
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal && iface.netmask) {
        const ipParts = iface.address.split('.').map(Number);
        const maskParts = iface.netmask.split('.').map(Number);
        if (ipParts.length === 4 && maskParts.length === 4) {
          const bcast = ipParts.map((p, i) => (p | (~maskParts[i] & 255))).join('.');
          addresses.add(bcast);
        }
      }
    }
  }
  return Array.from(addresses);
}

async function discoverViaUdp(timeoutMs = 1500): Promise<DiscoveredJellyfinServer[]> {
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredJellyfinServer>();
    let socket: dgram.Socket | null = null;

    const finish = () => {
      try {
        socket?.close();
      } catch {
        // ignore
      }
      resolve(Array.from(found.values()));
    };

    try {
      socket = dgram.createSocket('udp4');
      const timer = setTimeout(finish, timeoutMs);

      socket.on('error', () => {
        clearTimeout(timer);
        finish();
      });

      socket.on('message', (msg, rinfo) => {
        try {
          const data = JSON.parse(msg.toString('utf8')) as {
            Id?: string;
            Name?: string;
            Address?: string;
            EndpointAddress?: string;
          };
          const addr = (data.Address || `http://${rinfo.address}:8096`).replace(/\/+$/, '');
          const key = data.Id || addr;
          found.set(key, {
            id: key,
            name: data.Name || 'Jellyfin Server',
            address: addr,
            source: 'udp',
          });
        } catch {
          // ignore malformed packet
        }
      });

      socket.bind(0, () => {
        try {
          socket?.setBroadcast(true);
          const payload = Buffer.from('who is JellyfinServer?');
          for (const bcast of getBroadcastAddresses()) {
            socket?.send(payload, 0, payload.length, 7359, bcast);
          }
        } catch {
          // ignore broadcast error
        }
      });
    } catch {
      finish();
    }
  });
}

async function probeCandidate(candidateUrl: string): Promise<DiscoveredJellyfinServer | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(`${candidateUrl}/System/Info/Public`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const info = (await res.json()) as {
      Id?: string;
      ServerName?: string;
      Version?: string;
    };
    if (!info?.ServerName) return null;
    return {
      id: info.Id || candidateUrl,
      name: info.ServerName,
      address: candidateUrl,
      version: info.Version,
      source: 'probe',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeServerUrl(rawServer: string): URL | null {
  try {
    const trimmed = rawServer.trim().replace(/\/+$/, '');
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function buildTargetUrl(baseUrl: URL, rawPath: string): URL | null {
  if (!rawPath || !rawPath.startsWith('/') || rawPath.startsWith('//')) {
    return null;
  }
  try {
    const baseStr = baseUrl.toString().replace(/\/+$/, '');
    return new URL(`${baseStr}${rawPath}`);
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Auto-discover Jellyfin servers via UDP port 7359 + local network host probing
  app.get('/api/jellyfin/discover', async (req, res) => {
    const extraHost = typeof req.query.hint === 'string' ? req.query.hint.trim() : '';
    const candidates = [
      'http://127.0.0.1:8096',
      'http://localhost:8096',
      'http://jellyfin.local:8096',
      'http://nas.local:8096',
      'http://truenas.local:8096',
      'http://homeassistant.local:8096',
    ];
    if (extraHost) {
      const normalized = normalizeServerUrl(
        extraHost.startsWith('http') ? extraHost : `http://${extraHost}:8096`
      );
      if (normalized) {
        candidates.unshift(normalized.toString().replace(/\/+$/, ''));
      }
    }

    const [udpServers, probed] = await Promise.all([
      discoverViaUdp(1500),
      Promise.all(candidates.map((c) => probeCandidate(c))),
    ]);

    const merged = new Map<string, DiscoveredJellyfinServer>();
    for (const s of [...udpServers, ...probed.filter((x): x is DiscoveredJellyfinServer => x !== null)]) {
      if (!merged.has(s.address)) {
        merged.set(s.address, s);
      }
    }

    res.json({ servers: Array.from(merged.values()) });
  });

  // Jellyfin JSON / API proxy (avoids browser CORS issues with remote servers)
  app.all('/api/jellyfin/proxy', async (req, res) => {
    const serverHeader = String(req.headers['x-jf-server'] || req.query.server || '');
    const apiPath = String(req.headers['x-jf-path'] || req.query.path || '');

    const baseUrl = normalizeServerUrl(serverHeader);
    if (!baseUrl) {
      res.status(400).json({ error: 'Некорректный URL сервера Jellyfin.' });
      return;
    }

    const targetUrl = buildTargetUrl(baseUrl, apiPath);
    if (!targetUrl) {
      res.status(400).json({ error: 'Некорректный путь запроса Jellyfin API.' });
      return;
    }

    const forwardHeaders: Record<string, string> = {
      Accept: 'application/json',
    };

    const embyAuth = req.headers['x-emby-authorization'];
    if (typeof embyAuth === 'string' && embyAuth.length > 0) {
      forwardHeaders['X-Emby-Authorization'] = embyAuth;
    }
    const embyToken = req.headers['x-emby-token'];
    if (typeof embyToken === 'string' && embyToken.length > 0) {
      forwardHeaders['X-Emby-Token'] = embyToken;
    }
    if (req.headers['content-type'] && typeof req.headers['content-type'] === 'string') {
      forwardHeaders['Content-Type'] = req.headers['content-type'];
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const upstream = await fetch(targetUrl.toString(), {
        method: req.method,
        headers: forwardHeaders,
        body:
          req.method !== 'GET' && req.method !== 'HEAD' && req.body && Object.keys(req.body).length > 0
            ? JSON.stringify(req.body)
            : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const contentType = upstream.headers.get('content-type') || 'application/json';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);

      if (upstream.status === 204) {
        res.end();
        return;
      }

      const text = await upstream.text();
      res.send(text);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Ошибка соединения с сервером Jellyfin';
      res.status(502).json({
        error: `Не удалось подключиться к серверу Jellyfin: ${message}`,
      });
    }
  });

  // Jellyfin media stream & image proxy (supports Range headers for HTML5 video/audio seeking)
  app.get('/api/jellyfin/media', async (req, res) => {
    const serverParam = String(req.query.server || '');
    const pathParam = String(req.query.path || '');
    const tokenParam = String(req.query.token || '');

    const baseUrl = normalizeServerUrl(serverParam);
    if (!baseUrl) {
      res.status(400).send('Invalid Jellyfin server URL');
      return;
    }

    const targetUrl = buildTargetUrl(baseUrl, pathParam);
    if (!targetUrl) {
      res.status(400).send('Invalid Jellyfin media path');
      return;
    }

    if (tokenParam && !targetUrl.searchParams.has('api_key')) {
      targetUrl.searchParams.set('api_key', tokenParam);
    }

    const headers: Record<string, string> = {};
    if (typeof req.headers.range === 'string') {
      headers.Range = req.headers.range;
    }

    try {
      const upstream = await fetch(targetUrl.toString(), { headers });
      res.status(upstream.status);

      const passHeaders = [
        'content-type',
        'content-length',
        'content-range',
        'accept-ranges',
        'cache-control',
      ];
      for (const h of passHeaders) {
        const val = upstream.headers.get(h);
        if (val) {
          res.setHeader(h, val);
        }
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch {
      res.status(502).send('Failed to stream media from Jellyfin');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Джеллик server running on http://0.0.0.0:${PORT}`);
  });
}

createServer();
