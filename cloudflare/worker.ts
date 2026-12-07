//import './worker-types';
import { ApiEnv, handleApiRequest } from '../src/shared/apiRouter';
import { DbAdapter } from '../src/shared/dbAdapter';

export interface WorkerEnv extends ApiEnv {
  DB: import('./worker-types').CfD1Database;
  ASSETS: import('./worker-types').CfFetcher;
  MABAR_ROOM: import('./worker-types').CfDurableObjectNamespace;
}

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

const ALLOWED_EMOTES = new Set([
  'Semangat!',
  'Ayo lompat!',
  'Tunggu aku!',
  'Hore, gerbang terbuka!',
]);

const AVATAR_COLORS = [0x2563eb, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6, 0x06b6d4];

let isolateFallbackSecret: string | null = null;
function getIsolateSessionSecret(env: WorkerEnv): string {
  const configured = env.SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!isolateFallbackSecret) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
    isolateFallbackSecret = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return isolateFallbackSecret;
}

function createD1Adapter(d1: import('./worker-types').CfD1Database): DbAdapter {
  return {
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await d1.prepare(sql).bind(...params).all<T>();
      return res.results ?? [];
    },
    async first<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | null> {
      return d1.prepare(sql).bind(...params).first<T>();
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = await d1.prepare(sql).bind(...params).run();
      return { changes: Number(res.meta?.changes ?? 0) };
    },
  };
}

function sanitizeString(val: unknown, maxLen: number, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeNum(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeRoomId(val: string | null): string {
  if (!val) return 'kelas-1-pai';
  const cleaned = val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'kelas-1-pai';
}

export class MabarRoom {
  private ctx: import('./worker-types').CfDurableObjectState;

  constructor(ctx: import('./worker-types').CfDurableObjectState) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      playerId: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      player: null,
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(
    ws: import('./worker-types').CfWebSocket,
    message: string | ArrayBuffer
  ): Promise<void> {
    const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const attachment = (ws.deserializeAttachment() as {
      playerId: string;
      player: PlayerState | null;
    } | null) ?? {
      playerId: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      player: null,
    };

    const type = msg.type;
    if (type === 'join') {
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const playerState: PlayerState = {
        id: attachment.playerId,
        name: sanitizeString(msg.name, 28, 'Siswa'),
        absen: sanitizeString(msg.absen, 12, '-'),
        grade: Math.round(sanitizeNum(msg.grade, 1, 6, 1)),
        subject: sanitizeString(msg.subject, 20, 'PAI'),
        color,
        x: 0,
        y: 0.1,
        z: 4.5,
        yaw: 0,
        anim: 'idle',
        stage: 1,
        score: 0,
      };
      attachment.player = playerState;
      ws.serializeAttachment(attachment);

      const peers: PlayerState[] = [];
      for (const sock of this.ctx.getWebSockets()) {
        if (sock === ws) continue;
        const other = sock.deserializeAttachment() as { player: PlayerState | null } | null;
        if (other?.player && other.player.id !== playerState.id) {
          peers.push(other.player);
        }
      }

      ws.send(
        JSON.stringify({
          type: 'room:init',
          playerId: playerState.id,
          roomId: sanitizeRoomId(typeof msg.roomId === 'string' ? msg.roomId : null),
          selfColor: color,
          peers,
        })
      );

      this.broadcast({ type: 'player:joined', player: playerState }, ws);
      return;
    }

    if (!attachment.player) return;

    if (type === 'move') {
      const p = attachment.player;
      p.x = sanitizeNum(msg.x, -60, 60, p.x);
      p.y = sanitizeNum(msg.y, -20, 40, p.y);
      p.z = sanitizeNum(msg.z, -160, 40, p.z);
      p.yaw = sanitizeNum(msg.yaw, -10, 10, p.yaw);
      p.anim = msg.anim === 'walk' || msg.anim === 'jump' ? msg.anim : 'idle';
      p.stage = Math.round(sanitizeNum(msg.stage, 1, 5, p.stage));
      p.score = Math.round(sanitizeNum(msg.score, 0, 5000, p.score));
      ws.serializeAttachment(attachment);

      this.broadcast({ type: 'player:moved', player: p }, ws);
    } else if (type === 'emote') {
      const text = typeof msg.text === 'string' && ALLOWED_EMOTES.has(msg.text) ? msg.text : null;
      if (text) {
        this.broadcast({
          type: 'player:emote',
          playerId: attachment.player.id,
          name: attachment.player.name,
          text,
        });
      }
    }
  }

  async webSocketClose(ws: import('./worker-types').CfWebSocket): Promise<void> {
    this.notifyLeft(ws);
  }

  async webSocketError(ws: import('./worker-types').CfWebSocket): Promise<void> {
    this.notifyLeft(ws);
  }

  private notifyLeft(ws: import('./worker-types').CfWebSocket) {
    const attachment = ws.deserializeAttachment() as {
      playerId?: string;
      player?: PlayerState | null;
    } | null;
    if (attachment?.player) {
      this.broadcast({ type: 'player:left', playerId: attachment.player.id }, ws);
    }
  }

  private broadcast(payload: unknown, exclude?: import('./worker-types').CfWebSocket) {
    const encoded = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock !== exclude) {
        try {
          sock.send(encoded);
        } catch {
          // Ignore closed socket
        }
      }
    }
  }
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: import('./worker-types').CfExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/ws-mabar') {
      const roomId = sanitizeRoomId(url.searchParams.get('room'));
      const stub = env.MABAR_ROOM.get(env.MABAR_ROOM.idFromName(roomId));
      return stub.fetch(request);
    }

    if (url.pathname.startsWith('/api/')) {
      const db = createD1Adapter(env.DB);
      const secret = getIsolateSessionSecret(env);
      return handleApiRequest(request, db, env, secret, (p) => ctx.waitUntil(p));
    }

    return env.ASSETS.fetch(request);
  },
};
