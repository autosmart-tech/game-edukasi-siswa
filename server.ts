import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { handleApiRequest } from './src/shared/apiRouter';
import { DbAdapter } from './src/shared/dbAdapter';

interface PlayerState {
  id: string;
  name: string;
  absen: string;
  grade: number;
  subject: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: 'idle' | 'walk' | 'jump';
  stage: number;
  score: number;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomId: string;
}

const ALLOWED_EMOTES = new Set([
  'Semangat!',
  'Ayo lompat!',
  'Tunggu aku!',
  'Hore, gerbang terbuka!',
]);

const AVATAR_COLORS = [0x2563eb, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6, 0x06b6d4];
const MAX_API_BODY_BYTES = 1024 * 1024;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sanitizeString(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeRoomId(val: unknown): string {
  if (typeof val !== 'string') return 'kelas-1-pai';
  const cleaned = val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'kelas-1-pai';
}

function createLocalSqliteAdapter(): DbAdapter {
  const dataDir = path.resolve(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'app.sqlite');
  const sqlite = new DatabaseSync(dbPath);
  const schemaPath = path.resolve(__dirname, 'cloudflare', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  sqlite.exec(schemaSql);

  return {
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = sqlite.prepare(sql);
      return stmt.all(...params) as unknown as T[];
    },
    async first<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...params);
      return (row as unknown as T | undefined) ?? null;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const stmt = sqlite.prepare(sql);
      const res = stmt.run(...params);
      return { changes: Number(res.changes ?? 0) };
    },
  };
}

async function readRawBody(req: express.Request): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_API_BODY_BYTES) {
        reject(new Error('Payload terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const db = createLocalSqliteAdapter();
  const sessionSecret = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

  app.all('/api/*', async (req, res) => {
    try {
      const bodyBuf = await readRawBody(req);
      const fullUrl = `http://${req.headers.host || `127.0.0.1:${port}`}${req.originalUrl}`;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }

      const webReq = new Request(fullUrl, {
        method: req.method,
        headers,
        body: bodyBuf && bodyBuf.length > 0 ? (bodyBuf as unknown as BodyInit) : undefined,
      });

      const webRes = await handleApiRequest(
        webReq,
        db,
        {
          SESSION_SECRET: sessionSecret,
          ADMIN_USERNAME: process.env.ADMIN_USERNAME,
          ADMIN_PIN: process.env.ADMIN_PIN,
          GSHEET_WEBHOOK_URL: process.env.GSHEET_WEBHOOK_URL,
          GSHEET_WEBHOOK_SECRET: process.env.GSHEET_WEBHOOK_SECRET,
        },
        sessionSecret
      );

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const out = Buffer.from(await webRes.arrayBuffer());
      res.send(out);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const pathname = req.url ? req.url.split('?')[0] : '';
    if (pathname === '/ws-mabar') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const rooms = new Map<string, Map<string, PlayerState>>();
  const sessions = new Map<WebSocket, ClientSession>();

  function broadcastToRoom(roomId: string, payload: unknown, excludeWs?: WebSocket) {
    const msg = JSON.stringify(payload);
    for (const [sock, session] of sessions.entries()) {
      if (session.roomId === roomId && sock !== excludeWs && sock.readyState === WebSocket.OPEN) {
        sock.send(msg);
      }
    }
  }

  function removeClient(ws: WebSocket) {
    const session = sessions.get(ws);
    if (!session) return;
    sessions.delete(ws);

    const room = rooms.get(session.roomId);
    if (room) {
      room.delete(session.playerId);
      if (room.size === 0) {
        rooms.delete(session.roomId);
      } else {
        broadcastToRoom(session.roomId, {
          type: 'player:left',
          playerId: session.playerId,
        });
      }
    }
  }

  wss.on('connection', (ws) => {
    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'join') {
        removeClient(ws);
        const roomId = sanitizeRoomId(msg.roomId);
        const name = sanitizeString(msg.name, 28, 'Siswa');
        const absen = sanitizeString(msg.absen, 12, '-');
        const grade = Math.round(sanitizeNum(msg.grade, 1, 6, 1));
        const subject = sanitizeString(msg.subject, 20, 'PAI');
        const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

        let room = rooms.get(roomId);
        if (!room) {
          room = new Map();
          rooms.set(roomId, room);
        }

        const playerState: PlayerState = {
          id: playerId,
          name,
          absen,
          grade,
          subject,
          color,
          x: 0,
          y: 0.1,
          z: 4.5,
          yaw: 0,
          anim: 'idle',
          stage: 1,
          score: 0,
        };

        room.set(playerId, playerState);
        sessions.set(ws, { ws, playerId, roomId });

        const peers = Array.from(room.values()).filter((p) => p.id !== playerId);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'room:init',
              playerId,
              roomId,
              selfColor: color,
              peers,
            })
          );
        }

        broadcastToRoom(roomId, { type: 'player:joined', player: playerState }, ws);
        return;
      }

      const session = sessions.get(ws);
      if (!session) return;
      const room = rooms.get(session.roomId);
      const current = room?.get(session.playerId);
      if (!current) return;

      if (type === 'move') {
        current.x = sanitizeNum(msg.x, -60, 60, current.x);
        current.y = sanitizeNum(msg.y, -20, 40, current.y);
        current.z = sanitizeNum(msg.z, -160, 40, current.z);
        current.yaw = sanitizeNum(msg.yaw, -10, 10, current.yaw);
        current.anim = msg.anim === 'walk' || msg.anim === 'jump' ? msg.anim : 'idle';
        current.stage = Math.round(sanitizeNum(msg.stage, 1, 5, current.stage));
        current.score = Math.round(sanitizeNum(msg.score, 0, 5000, current.score));

        broadcastToRoom(
          session.roomId,
          {
            type: 'player:moved',
            player: current,
          },
          ws
        );
      } else if (type === 'emote') {
        const text = typeof msg.text === 'string' && ALLOWED_EMOTES.has(msg.text) ? msg.text : null;
        if (text) {
          broadcastToRoom(session.roomId, {
            type: 'player:emote',
            playerId: session.playerId,
            name: current.name,
            text,
          });
        }
      }
    });

    ws.on('close', () => removeClient(ws));
    ws.on('error', () => removeClient(ws));
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`MIS UNGGULAN AL-QUR'AN server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
