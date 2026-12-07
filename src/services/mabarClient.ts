export interface RemotePlayerState {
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

export interface EmoteMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
}

export type MabarConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'offline';

export interface MabarCallbacks {
  onStatusChange: (status: MabarConnectionStatus) => void;
  onPeersSync: (peers: RemotePlayerState[]) => void;
  onPeerMoved: (peer: RemotePlayerState) => void;
  onPeerLeft: (playerId: string) => void;
  onEmote: (msg: EmoteMessage) => void;
}

export class MabarClient {
  private ws: WebSocket | null = null;
  private callbacks: MabarCallbacks;
  private peers = new Map<string, RemotePlayerState>();
  private myId: string | null = null;
  private closedManually = false;

  constructor(callbacks: MabarCallbacks) {
    this.callbacks = callbacks;
  }

  connect(info: {
    roomId: string;
    name: string;
    absen: string;
    grade: number;
    subject: string;
  }) {
    this.disconnect();
    this.closedManually = false;
    this.callbacks.onStatusChange('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws-mabar?room=${encodeURIComponent(info.roomId)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (this.closedManually) return;
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId: info.roomId,
            name: info.name,
            absen: info.absen,
            grade: info.grade,
            subject: info.subject,
          })
        );
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (data.type === 'room:init') {
          this.myId = String(data.playerId || '');
          this.peers.clear();
          const initialPeers = Array.isArray(data.peers) ? (data.peers as RemotePlayerState[]) : [];
          for (const p of initialPeers) {
            if (p.id !== this.myId) {
              this.peers.set(p.id, p);
            }
          }
          this.callbacks.onStatusChange('connected');
          this.callbacks.onPeersSync(Array.from(this.peers.values()));
        } else if (data.type === 'player:joined' || data.type === 'player:moved') {
          const peer = data.player as RemotePlayerState | undefined;
          if (!peer || peer.id === this.myId) return;
          this.peers.set(peer.id, peer);
          this.callbacks.onPeerMoved(peer);
          if (data.type === 'player:joined') {
            this.callbacks.onPeersSync(Array.from(this.peers.values()));
          }
        } else if (data.type === 'player:left') {
          const pid = String(data.playerId || '');
          if (this.peers.delete(pid)) {
            this.callbacks.onPeerLeft(pid);
            this.callbacks.onPeersSync(Array.from(this.peers.values()));
          }
        } else if (data.type === 'player:emote') {
          this.callbacks.onEmote({
            id: `${Date.now()}_${Math.random()}`,
            playerId: String(data.playerId || ''),
            name: String(data.name || ''),
            text: String(data.text || ''),
          });
        }
      };

      ws.onerror = () => {
        if (!this.closedManually) {
          this.callbacks.onStatusChange('offline');
        }
      };

      ws.onclose = () => {
        if (!this.closedManually) {
          this.callbacks.onStatusChange('offline');
        }
      };
    } catch {
      this.callbacks.onStatusChange('offline');
    }
  }

  sendMove(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: 'idle' | 'walk' | 'jump';
    stage: number;
    score: number;
  }) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'move', ...state }));
    }
  }

  sendEmote(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'emote', text }));
    }
  }

  disconnect() {
    this.closedManually = true;
    this.peers.clear();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onStatusChange('disconnected');
    this.callbacks.onPeersSync([]);
  }
}
