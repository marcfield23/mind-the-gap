import {createClient, type RealtimeChannel, type SupabaseClient} from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://oxxfnfzqpmycfehijktf.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_unmJRVD-jTXwbQ94Zpwq-Q_3dMsEx1A';

const DRIVER_NAME_KEY = 'mind-the-gap:driver-name';
const SESSION_PLAYER_ID_KEY = 'mind-the-gap:session-player-id';

export const LIVE_ROOM_TOPIC = 'speedrun:live';
export const MIN_RACE_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 4;
export const RACE_COUNTDOWN_MS = 3000;
export const TELEMETRY_INTERVAL_MS = 65;

export const RACER_COLORS = [
  '#9bdfcb', // GVB Mint
  '#f0b971', // Canal Gold
  '#f08c7d', // Tulip Coral
  '#7eb8f2', // Prinsen Sky
] as const;

export type OvershootMode = 'penalty' | 'dnf';
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type PlayerActivity = 'lobby' | 'racing';

export type RoomPlayer = {
  id: string;
  name: string;
  joinedAt: number;
  activity: PlayerActivity;
  color: string;
  isSelf: boolean;
};

export type RacerTelemetry = {
  id: string;
  raceId: string;
  s: number;
  v: number;
  doors: boolean;
  braking: boolean;
  index: number;
  served: number;
  elapsed: number;
  finished: boolean;
  finishTime: number | null;
  dnf: string | null;
  avgError: number | null;
  overshoots: number;
  seq: number;
};

export type RaceStartEvent = {
  raceId: string;
  countdownMs: number;
  overshootMode: OvershootMode;
  startedBy: string;
  startedByName: string;
};

export type HornEvent = {
  id: string;
  raceId: string;
  s: number;
};

type PresenceMeta = {
  id: string;
  name: string;
  joinedAt: number;
  activity?: PlayerActivity;
  overshootMode?: OvershootMode;
};

export type RivalRenderState = {
  id: string;
  name: string;
  color: string;
  s: number;
  v: number;
  doors: boolean;
  braking: boolean;
  finished: boolean;
  dnf: boolean;
};

export type RivalTrackRecord = {
  telemetry: RacerTelemetry;
  receivedAt: number;
  displayS: number;
  lastStepAt: number;
};

let clientSingleton: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient {
  if (!clientSingleton) {
    const url = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_KEY;
    clientSingleton = createClient(url, key, {
      auth: {persistSession: false, autoRefreshToken: false},
      realtime: {params: {eventsPerSecond: 30}},
    });
  }
  return clientSingleton;
}

export function getSessionPlayerId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 12)
        : `p${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    window.sessionStorage.setItem(SESSION_PLAYER_ID_KEY, generated);
    return generated;
  } catch {
    return `p${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function loadDriverName(): string {
  try {
    const stored = window.localStorage.getItem(DRIVER_NAME_KEY)?.trim();
    if (stored) return stored.slice(0, 18);
  } catch {
    /* Ignore storage restrictions. */
  }
  return '';
}

export function saveDriverName(name: string): void {
  try {
    const cleaned = sanitizeDriverName(name);
    if (cleaned) window.localStorage.setItem(DRIVER_NAME_KEY, cleaned);
  } catch {
    /* Ignore storage restrictions. */
  }
}

export function sanitizeDriverName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 18);
}

export function hasLiveRoomParamInUrl(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.has('live') || params.has('room');
  } catch {
    return false;
  }
}

export function buildLiveRoomShareUrl(): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.set('live', '1');
    url.hash = '';
    return url.toString();
  } catch {
    return '?live=1';
  }
}

export function syncLiveRoomInUrl(active: boolean): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    if (active) url.searchParams.set('live', '1');
    else url.searchParams.delete('live');
    window.history.replaceState({}, '', url.toString());
  } catch {
    /* Ignore history API restrictions. */
  }
}

export function advanceRivalPosition(record: RivalTrackRecord, now: number): number {
  const dt = Math.max(0, Math.min(0.1, (now - record.lastStepAt) / 1000));
  record.lastStepAt = now;
  const age = Math.max(0, Math.min(0.32, (now - record.receivedAt) / 1000));
  const predicted = record.telemetry.doors || record.telemetry.finished || record.telemetry.dnf
    ? record.telemetry.s
    : record.telemetry.s + record.telemetry.v * age;
  const gap = predicted - record.displayS;
  if (Math.abs(gap) > 14 || dt === 0) {
    record.displayS = predicted;
  } else {
    const alpha = 1 - Math.exp(-dt * 14);
    record.displayS += gap * alpha;
  }
  return record.displayS;
}

export type MultiplayerCallbacks = {
  onStatus: (status: ConnectionStatus, error?: string) => void;
  onPlayers: (players: RoomPlayer[]) => void;
  onOvershootMode: (mode: OvershootMode) => void;
  onRaceStart: (event: RaceStartEvent) => void;
  onTelemetry: (telemetry: RacerTelemetry) => void;
  onHorn: (event: HornEvent) => void;
};

export class LiveSpeedRunRoom {
  readonly playerId: string;
  private supabase: SupabaseClient;
  private channel: RealtimeChannel | null = null;
  private callbacks: MultiplayerCallbacks;
  private joinedAt: number;
  private name: string;
  private activity: PlayerActivity = 'lobby';
  private overshootMode: OvershootMode = 'penalty';
  private closed = false;
  private lastSendAt = 0;
  private seq = 0;

  constructor(playerId: string, name: string, callbacks: MultiplayerCallbacks) {
    this.playerId = playerId;
    this.name = sanitizeDriverName(name) || 'Driver';
    this.callbacks = callbacks;
    this.joinedAt = Date.now();
    this.supabase = getSupabaseClient();
  }

  connect(): void {
    if (this.closed) return;
    this.callbacks.onStatus('connecting');
    const channel = this.supabase.channel(LIVE_ROOM_TOPIC, {
      config: {
        presence: {key: this.playerId},
        broadcast: {self: true, ack: false},
      },
    });
    this.channel = channel;

    channel
      .on('presence', {event: 'sync'}, () => {
        if (this.closed || !this.channel) return;
        const raw = this.channel.presenceState<PresenceMeta>();
        const entries: PresenceMeta[] = [];
        for (const [key, list] of Object.entries(raw)) {
          if (!list || list.length === 0) continue;
          const latest = list[list.length - 1];
          entries.push({
            id: latest.id || key,
            name: sanitizeDriverName(latest.name || 'Driver') || 'Driver',
            joinedAt: typeof latest.joinedAt === 'number' ? latest.joinedAt : Date.now(),
            activity: latest.activity === 'racing' ? 'racing' : 'lobby',
            overshootMode: latest.overshootMode === 'dnf' ? 'dnf' : latest.overshootMode === 'penalty' ? 'penalty' : undefined,
          });
        }
        entries.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));

        const selfIndex = entries.findIndex(p => p.id === this.playerId);
        if (selfIndex >= MAX_ROOM_PLAYERS) {
          this.callbacks.onStatus('error', `Live room is full (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} drivers). Try again in a moment.`);
          void this.leave(false);
          return;
        }

        const limited = entries.slice(0, MAX_ROOM_PLAYERS);
        const players: RoomPlayer[] = limited.map((entry, idx) => ({
          id: entry.id,
          name: entry.name,
          joinedAt: entry.joinedAt,
          activity: entry.activity === 'racing' ? 'racing' : 'lobby',
          color: RACER_COLORS[idx % RACER_COLORS.length],
          isSelf: entry.id === this.playerId,
        }));
        this.callbacks.onPlayers(players);
      })
      .on('broadcast', {event: 'overshoot_mode'}, ({payload}) => {
        if (this.closed || !payload) return;
        const mode = (payload as {mode?: OvershootMode}).mode;
        if (mode === 'penalty' || mode === 'dnf') {
          this.overshootMode = mode;
          this.callbacks.onOvershootMode(mode);
        }
      })
      .on('broadcast', {event: 'race_start'}, ({payload}) => {
        if (this.closed || !payload) return;
        const ev = payload as Partial<RaceStartEvent>;
        if (!ev.raceId) return;
        this.callbacks.onRaceStart({
          raceId: ev.raceId,
          countdownMs: typeof ev.countdownMs === 'number' ? ev.countdownMs : RACE_COUNTDOWN_MS,
          overshootMode: ev.overshootMode === 'dnf' ? 'dnf' : 'penalty',
          startedBy: ev.startedBy ?? '',
          startedByName: ev.startedByName ?? 'Driver',
        });
      })
      .on('broadcast', {event: 'telemetry'}, ({payload}) => {
        if (this.closed || !payload) return;
        const t = payload as Partial<RacerTelemetry>;
        if (!t.id || t.id === this.playerId || !t.raceId) return;
        this.callbacks.onTelemetry(t as RacerTelemetry);
      })
      .on('broadcast', {event: 'horn'}, ({payload}) => {
        if (this.closed || !payload) return;
        const h = payload as Partial<HornEvent>;
        if (!h.id || h.id === this.playerId || !h.raceId) return;
        this.callbacks.onHorn({id: h.id, raceId: h.raceId, s: Number(h.s) || 0});
      })
      .subscribe(async status => {
        if (this.closed) return;
        if (status === 'SUBSCRIBED') {
          this.callbacks.onStatus('connected');
          await this.trackPresence();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.callbacks.onStatus('error', 'Could not connect to the live room. Check your network and try again.');
        }
      });
  }

  private async trackPresence(): Promise<void> {
    if (this.closed || !this.channel) return;
    const payload: PresenceMeta = {
      id: this.playerId,
      name: this.name,
      joinedAt: this.joinedAt,
      activity: this.activity,
      overshootMode: this.overshootMode,
    };
    try {
      await this.channel.track(payload);
    } catch {
      /* Ignore transient presence errors while disconnecting. */
    }
  }

  async setName(name: string): Promise<void> {
    const cleaned = sanitizeDriverName(name) || 'Driver';
    if (cleaned === this.name) return;
    this.name = cleaned;
    await this.trackPresence();
  }

  async setActivity(activity: PlayerActivity): Promise<void> {
    if (this.activity === activity) return;
    this.activity = activity;
    await this.trackPresence();
  }

  setOvershootMode(mode: OvershootMode): void {
    if (this.closed || !this.channel) return;
    this.overshootMode = mode;
    void this.channel.send({
      type: 'broadcast',
      event: 'overshoot_mode',
      payload: {mode},
    });
    void this.trackPresence();
  }

  startRace(overshootMode: OvershootMode): void {
    if (this.closed || !this.channel) return;
    this.overshootMode = overshootMode;
    const raceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    void this.channel.send({
      type: 'broadcast',
      event: 'race_start',
      payload: {
        raceId,
        countdownMs: RACE_COUNTDOWN_MS,
        overshootMode,
        startedBy: this.playerId,
        startedByName: this.name,
      } satisfies RaceStartEvent,
    });
  }

  sendTelemetry(
    data: Omit<RacerTelemetry, 'id' | 'seq'>,
    force = false,
  ): void {
    if (this.closed || !this.channel) return;
    const now = performance.now();
    if (!force && now - this.lastSendAt < TELEMETRY_INTERVAL_MS) return;
    this.lastSendAt = now;
    this.seq += 1;
    void this.channel.send({
      type: 'broadcast',
      event: 'telemetry',
      payload: {
        ...data,
        id: this.playerId,
        seq: this.seq,
      } satisfies RacerTelemetry,
    });
  }

  sendHorn(raceId: string, s: number): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'horn',
      payload: {id: this.playerId, raceId, s} satisfies HornEvent,
    });
  }

  async leave(notifyIdle = true): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    const ch = this.channel;
    this.channel = null;
    if (ch) {
      try {
        await ch.untrack();
      } catch {
        /* Ignore */
      }
      try {
        await this.supabase.removeChannel(ch);
      } catch {
        /* Ignore */
      }
    }
    if (notifyIdle) this.callbacks.onStatus('idle');
  }
}
