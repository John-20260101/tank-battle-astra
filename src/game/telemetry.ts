export const TELEMETRY_KEY = 'pixelarcade.telemetry.v1';
export const TELEMETRY_SCHEMA = 1;
export const TELEMETRY_MAX_EVENTS = 5000;
export const POSITION_SAMPLE_SECONDS = 1;
export const BASE_SAFE_RADIUS_TILES = 4;

export type SupplyCardId = 'armor' | 'boost' | 'repair';
export type PickupKind = 'core' | 'medkit';

export type TelemetryEventType =
  | 'run_start' | 'stage_pick' | 'card_take' | 'stage_start'
  | 'fire_level' | 'pickup' | 'life_change' | 'kill'
  | 'base_hit' | 'stage_clear' | 'run_end' | 'pos_sample';

export type TelemetryValue = string | number | boolean | null | string[];

export type TelemetryEvent = {
  seq: number;
  t: number;
  run: string;
  stage: number;
  type: TelemetryEventType;
  data?: Record<string, TelemetryValue>;
};

export type TelemetrySummary = {
  schema: number;
  runs: number;
  stagesStarted: number;
  stagesCleared: number;
  fire3StageMedian: number | null;
  fire4StageMedian: number | null;
  fire3ReachRate: number | null;
  fire4ReachRate: number | null;
  comboKillRate: number | null;
  baseHitsPerStage: number | null;
  noDamageClearRate: number | null;
  fullLifeRunShare: number | null;
  cardPickCounts: Record<SupplyCardId, number>;
  pickupCounts: Record<PickupKind, number>;
  campRatio: number | null;
};

type TelemetryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): TelemetryStorage | null => {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
};

const isEvent = (value: unknown): value is TelemetryEvent => {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<TelemetryEvent>;
  return typeof e.seq === 'number' && typeof e.t === 'number' && typeof e.run === 'string'
    && typeof e.stage === 'number' && typeof e.type === 'string';
};

const cloneEvent = (event: TelemetryEvent): TelemetryEvent => {
  if (!event.data) return { ...event };
  const data: Record<string, TelemetryValue> = {};
  for (const [key, value] of Object.entries(event.data)) {
    data[key] = Array.isArray(value) ? [...value] : value;
  }
  return { ...event, data };
};

const asNumber = (value: TelemetryValue | undefined): number | null => (
  typeof value === 'number' && Number.isFinite(value) ? value : null
);

const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export function summarizeTelemetry(events: TelemetryEvent[]): TelemetrySummary {
  const runStarts = events.filter(e => e.type === 'run_start').length;
  const stageStarts = events.filter(e => e.type === 'stage_start').length;
  const stageClears = events.filter(e => e.type === 'stage_clear');
  const runEnds = events.filter(e => e.type === 'run_end');
  const kills = events.filter(e => e.type === 'kill');
  const baseHits = events.filter(e => e.type === 'base_hit');
  const samples = events.filter(e => e.type === 'pos_sample');

  const reach = new Map<string, { fire3: number | null; fire4: number | null }>();
  const fullLifeRuns = new Set<string>();
  const cardPickCounts: Record<SupplyCardId, number> = { armor: 0, boost: 0, repair: 0 };
  const pickupCounts: Record<PickupKind, number> = { core: 0, medkit: 0 };

  for (const event of events) {
    if (event.type === 'fire_level') {
      const to = asNumber(event.data?.to);
      if (to !== null) {
        let hit = reach.get(event.run);
        if (!hit) { hit = { fire3: null, fire4: null }; reach.set(event.run, hit); }
        if (to >= 3 && hit.fire3 === null) hit.fire3 = event.stage;
        if (to === 4 && hit.fire4 === null) hit.fire4 = event.stage;
      }
    } else if (event.type === 'life_change') {
      if (asNumber(event.data?.to) === 5) fullLifeRuns.add(event.run);
    } else if (event.type === 'card_take') {
      const card = event.data?.card;
      if (card === 'armor' || card === 'boost' || card === 'repair') cardPickCounts[card] += 1;
    } else if (event.type === 'pickup') {
      const kind = event.data?.kind;
      if (kind === 'core' || kind === 'medkit') pickupCounts[kind] += 1;
    }
  }

  const fire3Stages: number[] = [];
  const fire4Stages: number[] = [];
  reach.forEach(hit => {
    if (hit.fire3 !== null) fire3Stages.push(hit.fire3);
    if (hit.fire4 !== null) fire4Stages.push(hit.fire4);
  });

  const endedRuns = runEnds.length;
  const comboKills = kills.filter(e => (asNumber(e.data?.comboChain) ?? 0) >= 2).length;
  const noDamageClears = stageClears.filter(e => e.data?.noDamage === true).length;
  const campSamples = samples.filter(e => {
    const x = asNumber(e.data?.x);
    const y = asNumber(e.data?.y);
    if (x === null || y === null) return false;
    return Math.max(Math.abs(x - 13), Math.abs(y - 14)) <= BASE_SAFE_RADIUS_TILES;
  }).length;

  return {
    schema: TELEMETRY_SCHEMA,
    runs: runStarts,
    stagesStarted: stageStarts,
    stagesCleared: stageClears.length,
    fire3StageMedian: median(fire3Stages),
    fire4StageMedian: median(fire4Stages),
    fire3ReachRate: endedRuns ? fire3Stages.length / endedRuns : null,
    fire4ReachRate: endedRuns ? fire4Stages.length / endedRuns : null,
    comboKillRate: kills.length ? comboKills / kills.length : null,
    baseHitsPerStage: stageStarts ? baseHits.length / stageStarts : null,
    noDamageClearRate: stageClears.length ? noDamageClears / stageClears.length : null,
    fullLifeRunShare: endedRuns ? fullLifeRuns.size / endedRuns : null,
    cardPickCounts,
    pickupCounts,
    campRatio: samples.length ? campSamples / samples.length : null,
  };
}

export class TelemetryLog {
  private storage: TelemetryStorage | null;
  private now: () => number;
  private events: TelemetryEvent[] = [];
  private seq = 0;
  private run = '';
  private startedAt: number;
  private runCounter = 0;

  constructor(storage?: TelemetryStorage | null, now?: () => number) {
    this.storage = storage === undefined ? defaultStorage() : storage;
    this.now = now ?? (() => Date.now());
    this.startedAt = this.now();
    this.load();
  }

  private reset() {
    this.events = [];
    this.seq = 0;
    try { this.storage?.removeItem(TELEMETRY_KEY); } catch { /* Storage is optional. */ }
  }

  private load() {
    const storage = this.storage;
    if (!storage) return;
    try {
      const raw = storage.getItem(TELEMETRY_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      let list: unknown = null;
      let seq = 0;
      if (Array.isArray(parsed)) {
        list = parsed;
      } else if (parsed && typeof parsed === 'object'
        && (parsed as { schema?: unknown }).schema === TELEMETRY_SCHEMA
        && Array.isArray((parsed as { events?: unknown }).events)) {
        list = (parsed as { events: unknown[] }).events;
        seq = Number((parsed as { seq?: unknown }).seq);
        if (!Number.isFinite(seq)) seq = 0;
      }
      if (!Array.isArray(list)) { this.reset(); return; }
      const valid = (list as unknown[]).filter(isEvent).slice(-TELEMETRY_MAX_EVENTS);
      this.events = valid;
      let maxSeq = seq;
      for (const event of valid) if (event.seq > maxSeq) maxSeq = event.seq;
      this.seq = maxSeq;
    } catch {
      this.reset();
    }
  }

  private persist() {
    if (!this.storage) return;
    try {
      this.storage.setItem(TELEMETRY_KEY, JSON.stringify({ schema: TELEMETRY_SCHEMA, seq: this.seq, events: this.events }));
    } catch { /* Quota or privacy mode: keep the in-memory copy. */ }
  }

  startRun(): string {
    this.runCounter += 1;
    this.run = `r_${this.now().toString(36)}_${this.runCounter.toString(36)}`;
    return this.run;
  }

  record(type: TelemetryEventType, stage: number, data?: Record<string, TelemetryValue>) {
    try {
      const event: TelemetryEvent = {
        seq: ++this.seq,
        t: Math.max(0, Math.round(this.now() - this.startedAt)),
        run: this.run,
        stage,
        type,
      };
      if (data !== undefined) event.data = data;
      this.events.push(event);
      if (this.events.length > TELEMETRY_MAX_EVENTS) this.events.splice(0, this.events.length - TELEMETRY_MAX_EVENTS);
      this.persist();
    } catch { /* Telemetry never interrupts gameplay. */ }
  }

  all(): TelemetryEvent[] {
    return this.events.map(cloneEvent);
  }

  clear() {
    this.reset();
    this.run = '';
  }

  summary(): TelemetrySummary {
    return summarizeTelemetry(this.all());
  }

  exportJson(): string {
    const events = this.all();
    return JSON.stringify({
      app: 'tank-battle-astra',
      schema: TELEMETRY_SCHEMA,
      exportedAt: new Date(this.now()).toISOString(),
      events,
      summary: summarizeTelemetry(events),
    }, null, 2);
  }
}
