import {createClient, type RealtimeChannel, type SupabaseClient} from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://oxxfnfzqpmycfehijktf.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_unmJRVD-jTXwbQ94Zpwq-Q_3dMsEx1A';

const DRIVER_NAME_KEY = 'mind-the-gap:driver-name';
const TRAM_COLOR_KEY = 'mind-the-gap:tram-color';
const SESSION_PLAYER_ID_KEY = 'mind-the-gap:session-player-id';

export const LIVE_ROOM_TOPIC = import.meta.env.VITE_LIVE_ROOM_TOPIC || 'speedrun:live';
export const MIN_RACE_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 4;
export const LOBBY_COUNTDOWN_MS = 10_000;
export const MAX_RACE_DURATION_MS = 3 * 60 * 1000;
export const OVERSHOOT_PENALTY_SECONDS = 5;
export const TELEMETRY_INTERVAL_MS = 65;

export const TRAM_COLOR_OPTIONS = [
  {name: 'GVB Mint', value: '#9bdfcb'},
  {name: 'Canal Gold', value: '#f0b971'},
  {name: 'Tulip Coral', value: '#f08c7d'},
  {name: 'Prinsen Sky', value: '#7eb8f2'},
  {name: 'GVB Blue', value: '#4a90d9'},
  {name: 'Oranje', value: '#f07c3e'},
  {name: 'Lavender', value: '#b89cf2'},
  {name: 'Brick Red', value: '#d95f5f'},
] as const;

export const RACER_COLORS = [
  '#9bdfcb', // GVB Mint
  '#f0b971', // Canal Gold
  '#f08c7d', // Tulip Coral
  '#7eb8f2', // Prinsen Sky
] as const;

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type PlayerActivity = 'room' | 'joined' | 'racing';

export type RoomPlayer = {
  id: string;
  name: string;
  joinedAt: number;
  activity: PlayerActivity;
  joinedRaceAt: number | null;
  readyToStart: boolean;
  raceId: string | null;
  raceStartedAt: number | null;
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

export type CountdownSyncEvent = {
  remainingMs: number;
};

export type RaceStartEvent = {
  raceId: string;
  startedAtEpochMs: number;
  maxDurationMs: number;
  participants: string[];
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
  color?: string;
  joinedAt: number;
  activity?: PlayerActivity;
  joinedRaceAt?: number;
  readyToStart?: boolean;
  raceId?: string;
  raceStartedAt?: number;
};

export type RivalRenderState = {
  id: string;
  name: string;
  color: string;
  lane: number;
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

export function sanitizeTramColor(raw: string | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  const match = TRAM_COLOR_OPTIONS.find(option => option.value.toLowerCase() === normalized);
  return match ? match.value : null;
}

export function loadTramColor(): string {
  try {
    return sanitizeTramColor(window.localStorage.getItem(TRAM_COLOR_KEY) ?? undefined) ?? '';
  } catch {
    return '';
  }
}

export function saveTramColor(color: string): void {
  try {
    const cleaned = sanitizeTramColor(color);
    if (cleaned) window.localStorage.setItem(TRAM_COLOR_KEY, cleaned);
  } catch {
    /* Ignore storage restrictions. */
  }
}

export function isPlayerActivelyRacing(player: RoomPlayer, nowEpochMs = Date.now()): boolean {
  if (player.activity !== 'racing') return false;
  if (player.raceStartedAt == null) return true;
  return nowEpochMs - player.raceStartedAt < MAX_RACE_DURATION_MS;
}

export function activeRaceRemainingMs(players: RoomPlayer[], nowEpochMs = Date.now()): number {
  let maxRemaining = 0;
  for (const player of players) {
    if (!isPlayerActivelyRacing(player, nowEpochMs)) continue;
    const rem =
      player.raceStartedAt != null
        ? Math.max(0, player.raceStartedAt + MAX_RACE_DURATION_MS - nowEpochMs)
        : MAX_RACE_DURATION_MS;
    if (rem > maxRemaining) maxRemaining = rem;
  }
  return maxRemaining;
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
  onCountdownSync: (event: CountdownSyncEvent) => void;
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
  private color: string | undefined;
  private activity: PlayerActivity = 'room';
  private joinedRaceAt: number | undefined;
  private readyToStart = false;
  private raceId: string | undefined;
  private raceStartedAt: number | undefined;
  private closed = false;
  private lastSendAt = 0;
  private seq = 0;

  constructor(playerId: string, name: string, callbacks: MultiplayerCallbacks, color?: string) {
    this.playerId = playerId;
    this.name = sanitizeDriverName(name) || 'Driver';
    this.color = sanitizeTramColor(color) ?? undefined;
    this.callbacks = callbacks;
    this.joinedAt = Date.now();
    this.supabase = getSupabaseClient();
  }

  get currentActivity(): PlayerActivity {
    return this.activity;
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
          const activity: PlayerActivity =
            latest.activity === 'racing'
              ? 'racing'
              : latest.activity === 'joined'
                ? 'joined'
                : 'room';
          entries.push({
            id: latest.id || key,
            name: sanitizeDriverName(latest.name || 'Driver') || 'Driver',
            color: sanitizeTramColor(latest.color) ?? undefined,
            joinedAt: typeof latest.joinedAt === 'number' ? latest.joinedAt : Date.now(),
            activity,
            joinedRaceAt: typeof latest.joinedRaceAt === 'number' ? latest.joinedRaceAt : undefined,
            readyToStart: Boolean(latest.readyToStart),
            raceId: typeof latest.raceId === 'string' ? latest.raceId : undefined,
            raceStartedAt: typeof latest.raceStartedAt === 'number' ? latest.raceStartedAt : undefined,
          });
        }
        entries.sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));

        const selfIndex = entries.findIndex(p => p.id === this.playerId);
        if (selfIndex >= MAX_ROOM_PLAYERS) {
          this.callbacks.onStatus('error', `Multiplayer room is full (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} drivers). Try again in a moment.`);
          void this.leave(false);
          return;
        }

        const limited = entries.slice(0, MAX_ROOM_PLAYERS);
        const players: RoomPlayer[] = limited.map((entry, idx) => ({
          id: entry.id,
          name: entry.name,
          joinedAt: entry.joinedAt,
          activity: entry.activity ?? 'room',
          joinedRaceAt: entry.joinedRaceAt ?? null,
          readyToStart: Boolean(entry.readyToStart),
          raceId: entry.raceId ?? null,
          raceStartedAt: entry.raceStartedAt ?? null,
          color: entry.color ?? RACER_COLORS[idx % RACER_COLORS.length],
          isSelf: entry.id === this.playerId,
        }));
        this.callbacks.onPlayers(players);
      })
      .on('broadcast', {event: 'countdown_sync'}, ({payload}) => {
        if (this.closed || !payload) return;
        const ev = payload as Partial<CountdownSyncEvent>;
        if (typeof ev.remainingMs !== 'number' || !Number.isFinite(ev.remainingMs)) return;
        this.callbacks.onCountdownSync({
          remainingMs: Math.max(0, Math.min(LOBBY_COUNTDOWN_MS, ev.remainingMs)),
        });
      })
      .on('broadcast', {event: 'race_start'}, ({payload}) => {
        if (this.closed || !payload) return;
        const ev = payload as Partial<RaceStartEvent>;
        if (!ev.raceId) return;
        const participants = Array.isArray(ev.participants)
          ? ev.participants.filter((id): id is string => typeof id === 'string')
          : [];
        this.callbacks.onRaceStart({
          raceId: ev.raceId,
          startedAtEpochMs: typeof ev.startedAtEpochMs === 'number' ? ev.startedAtEpochMs : Date.now(),
          maxDurationMs: typeof ev.maxDurationMs === 'number' ? ev.maxDurationMs : MAX_RACE_DURATION_MS,
          participants,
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
          this.callbacks.onStatus('error', 'Could not connect to multiplayer. Check your network and try again.');
        }
      });
  }

  private async trackPresence(): Promise<void> {
    if (this.closed || !this.channel) return;
    const payload: PresenceMeta = {
      id: this.playerId,
      name: this.name,
      color: this.color,
      joinedAt: this.joinedAt,
      activity: this.activity,
      joinedRaceAt: this.joinedRaceAt,
      readyToStart: this.readyToStart,
      raceId: this.raceId,
      raceStartedAt: this.raceStartedAt,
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

  async setColor(color: string): Promise<void> {
    const cleaned = sanitizeTramColor(color);
    if (!cleaned || cleaned === this.color) return;
    this.color = cleaned;
    await this.trackPresence();
  }

  async joinRace(): Promise<void> {
    if (this.activity === 'joined') return;
    this.activity = 'joined';
    this.joinedRaceAt = Date.now();
    this.readyToStart = false;
    this.raceId = undefined;
    this.raceStartedAt = undefined;
    await this.trackPresence();
  }

  async leaveRace(): Promise<void> {
    if (this.activity === 'room' && !this.readyToStart) return;
    this.activity = 'room';
    this.joinedRaceAt = undefined;
    this.readyToStart = false;
    this.raceId = undefined;
    this.raceStartedAt = undefined;
    await this.trackPresence();
  }

  async markReadyToStart(): Promise<void> {
    if (this.activity !== 'joined' || this.readyToStart) return;
    this.readyToStart = true;
    await this.trackPresence();
  }

  async clearReadyToStart(): Promise<void> {
    if (!this.readyToStart) return;
    this.readyToStart = false;
    await this.trackPresence();
  }

  async setRacing(raceId: string, raceStartedAt: number): Promise<void> {
    this.activity = 'racing';
    this.readyToStart = false;
    this.raceId = raceId;
    this.raceStartedAt = raceStartedAt;
    await this.trackPresence();
  }

  async finishRace(): Promise<void> {
    if (this.activity === 'room' && this.raceId === undefined) return;
    this.activity = 'room';
    this.joinedRaceAt = undefined;
    this.readyToStart = false;
    this.raceId = undefined;
    this.raceStartedAt = undefined;
    await this.trackPresence();
  }

  broadcastCountdown(remainingMs: number): void {
    if (this.closed || !this.channel) return;
    void this.channel.send({
      type: 'broadcast',
      event: 'countdown_sync',
      payload: {
        remainingMs: Math.max(0, Math.min(LOBBY_COUNTDOWN_MS, remainingMs)),
      } satisfies CountdownSyncEvent,
    });
  }

  startRace(participants: string[]): void {
    if (this.closed || !this.channel) return;
    const raceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    void this.channel.send({
      type: 'broadcast',
      event: 'race_start',
      payload: {
        raceId,
        startedAtEpochMs: Date.now(),
        maxDurationMs: MAX_RACE_DURATION_MS,
        participants,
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
