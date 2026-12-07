// Ambient types for Cloudflare Workers runtime so tsc --noEmit checks cloudflare/worker.ts cleanly

export interface CfD1PreparedStatement {
  bind(...values: unknown[]): CfD1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface CfD1Database {
  prepare(query: string): CfD1PreparedStatement;
}

export interface CfFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface CfDurableObjectId {
  toString(): string;
}

export interface CfDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

export interface CfDurableObjectNamespace {
  idFromName(name: string): CfDurableObjectId;
  get(id: CfDurableObjectId): CfDurableObjectStub;
}

export interface CfWebSocket extends WebSocket {
  accept?(): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface CfDurableObjectState {
  acceptWebSocket(ws: CfWebSocket): void;
  getWebSockets(): CfWebSocket[];
}

export interface CfExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

declare global {
  interface ResponseInit {
    webSocket?: WebSocket;
  }

  // eslint-disable-next-line no-var
  var WebSocketPair: {
    new (): { 0: CfWebSocket; 1: CfWebSocket };
  };
}
