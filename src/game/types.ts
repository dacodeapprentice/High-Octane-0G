export type GamePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type TrackId = 'harbour' | 'sector9';

export type RaceMode = 'gp' | 'time-trial';

export type CameraMode = 'chase' | 'far' | 'hood';

export interface CarSpec {
  id: string;
  name: string;
  team: string;
  number: string;
  bodyColor: string;
  accentColor: string;
  glowColor: string;
  wheelColor: string;
  topSpeedKmh: number;
  accel: number;
  grip: number;
  handling: number;
  description: string;
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  region: string;
  laps: number;
  roadWidth: number;
  shoulderWidth: number;
  lengthLabel: string;
  surfaceNote: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  waterLevel: number | null;
  primaryNeon: string;
  secondaryNeon: string;
  controlPoints: Array<[number, number, number]>;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapRacer {
  id: string;
  x: number;
  z: number;
  color: string;
  isPlayer: boolean;
}

export interface StandingEntry {
  id: string;
  name: string;
  team: string;
  color: string;
  number: string;
  position: number;
  isPlayer: boolean;
  lap: number;
  totalTimeMs: number | null;
  bestLapMs: number | null;
  finished: boolean;
  gapMs: number | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  trackId: TrackId;
  mode: RaceMode;
  cameraMode: CameraMode;
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  nitro: number; // 0..100 Overdrive energy
  isBoosting: boolean;
  isDrifting: boolean; // Air-brake slide
  isOffTrack: boolean;
  wrongWay: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  countdownValue: number; // 3, 2, 1, 0 (GO)
  bannerText: string | null;
  bannerTone: 'neutral' | 'cyan' | 'magenta' | 'amber' | 'emerald';
  standings: StandingEntry[];
  minimapRacers: MinimapRacer[];
  newBestLap: boolean;
  newBestRace: boolean;
  savedBestLapMs: number | null;
  savedBestRaceMs: number | null;
  muted: boolean;
  webglError: string | null;
}

export interface StoredRecord {
  bestLapMs?: number;
  bestRaceMs?: number;
}

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie',
    team: 'Kurogane Aero',
    number: '07',
    bodyColor: '#1a2333',
    accentColor: '#22d3ee',
    glowColor: '#06b6d4',
    wheelColor: '#94a3b8',
    topSpeedKmh: 430,
    accel: 1.0,
    grip: 1.0,
    handling: 1.0,
    description: 'Balanced twin-prong interceptor',
  },
  {
    id: 'kitsune',
    name: 'Kitsune',
    team: 'Neo-Shibuya Works',
    number: '14',
    bodyColor: '#29152f',
    accentColor: '#f472b6',
    glowColor: '#ec4899',
    wheelColor: '#e2e8f0',
    topSpeedKmh: 416,
    accel: 0.98,
    grip: 1.14,
    handling: 1.1,
    description: 'Sharp air-brake cornering craft',
  },
  {
    id: 'solaris',
    name: 'Solaris',
    team: 'Helios Syndicate',
    number: '22',
    bodyColor: '#2d2417',
    accentColor: '#fbbf24',
    glowColor: '#f59e0b',
    wheelColor: '#cbd5e1',
    topSpeedKmh: 448,
    accel: 1.06,
    grip: 0.93,
    handling: 0.96,
    description: 'High-thrust straightaway prototype',
  },
];

export const AI_RIVAL_SPECS: CarSpec[] = [
  {
    id: 'ai-viper',
    name: 'V. Sato',
    team: 'Shinjuku Pulse',
    number: '04',
    bodyColor: '#132a2e',
    accentColor: '#2dd4bf',
    glowColor: '#14b8a6',
    wheelColor: '#cbd5e1',
    topSpeedKmh: 424,
    accel: 0.99,
    grip: 1.0,
    handling: 1.0,
    description: 'Rival',
  },
  {
    id: 'ai-nova',
    name: 'R. Vance',
    team: 'Vespera Orbital',
    number: '11',
    bodyColor: '#2c1724',
    accentColor: '#fb7185',
    glowColor: '#f43f5e',
    wheelColor: '#cbd5e1',
    topSpeedKmh: 420,
    accel: 1.0,
    grip: 1.01,
    handling: 1.0,
    description: 'Rival',
  },
  {
    id: 'ai-ion',
    name: 'M. Kova',
    team: 'Aether Dynamics',
    number: '28',
    bodyColor: '#1d1c36',
    accentColor: '#a78bfa',
    glowColor: '#8b5cf6',
    wheelColor: '#cbd5e1',
    topSpeedKmh: 416,
    accel: 0.98,
    grip: 1.02,
    handling: 1.0,
    description: 'Rival',
  },
];

export const TRACK_SPECS: Record<TrackId, TrackSpec> = {
  harbour: {
    id: 'harbour',
    name: 'Neo Harbour',
    region: 'District 04 Skyway',
    laps: 3,
    roadWidth: 20,
    shoulderWidth: 3.2,
    lengthLabel: '2.1 km',
    surfaceNote: 'Suspended bay highway & high-speed hyper-bends',
    skyTop: '#060916',
    skyHorizon: '#2a1647',
    fogColor: '#14112b',
    fogDensity: 0.0018,
    waterLevel: -8.0,
    primaryNeon: '#06b6d4',
    secondaryNeon: '#ec4899',
    controlPoints: [
      [0, 6.0, 0],
      [0, 6.0, -105],
      [0, 8.5, -205],
      [48, 13.0, -278],
      [136, 17.5, -285],
      [204, 15.0, -225],
      [212, 10.0, -135],
      [158, 7.5, -72],
      [176, 11.0, 18],
      [216, 14.0, 102],
      [178, 15.5, 186],
      [92, 11.0, 212],
      [20, 7.5, 162],
      [-2, 6.0, 88],
    ],
  },
  sector9: {
    id: 'sector9',
    name: 'Sector Nine',
    region: 'Vertical Core',
    laps: 3,
    roadWidth: 18.5,
    shoulderWidth: 2.8,
    lengthLabel: '2.2 km',
    surfaceNote: 'Tower canyons, steep drops & technical chicanes',
    skyTop: '#050811',
    skyHorizon: '#102b3c',
    fogColor: '#0c1829',
    fogDensity: 0.002,
    waterLevel: null,
    primaryNeon: '#f59e0b',
    secondaryNeon: '#06b6d4',
    controlPoints: [
      [0, 12.0, 0],
      [0, 12.0, -110],
      [28, 17.0, -205],
      [110, 25.0, -245],
      [172, 32.0, -178],
      [132, 36.0, -96],
      [205, 31.0, -24],
      [236, 22.0, 72],
      [172, 17.0, 156],
      [90, 14.0, 126],
      [62, 13.0, 206],
      [-16, 11.0, 232],
      [-58, 10.5, 160],
      [-14, 12.0, 82],
    ],
  },
};

const STORAGE_PREFIX = 'apex-circuit-ag-records-v1';

export function getRecordKey(trackId: TrackId, mode: RaceMode): string {
  return `${STORAGE_PREFIX}:${trackId}:${mode}`;
}

export function loadRecord(trackId: TrackId, mode: RaceMode): StoredRecord {
  try {
    const raw = window.localStorage.getItem(getRecordKey(trackId, mode));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredRecord;
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveRecord(trackId: TrackId, mode: RaceMode, record: StoredRecord): void {
  try {
    window.localStorage.setItem(getRecordKey(trackId, mode), JSON.stringify(record));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function formatTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${hundredths
    .toString()
    .padStart(2, '0')}`;
}

export function formatGap(ms: number | null): string {
  if (ms === null || ms <= 0) return 'Leader';
  const seconds = ms / 1000;
  return `+${seconds.toFixed(2)}s`;
}
