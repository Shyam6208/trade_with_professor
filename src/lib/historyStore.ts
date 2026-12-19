import fs from 'node:fs';
import path from 'node:path';

export interface FiiDiiHistoryPoint {
  date: string;
  fiiNet: number;
  diiNet: number;
  combinedNet: number;
  savedAt: string;
}

export interface IntradayOiPoint {
  ts: number;
  label: string;
  spot: number;
  totalCeOi: number;
  totalPeOi: number;
  pcr: number | null;
  atmStraddle: number | null;
  maxPain: number | null;
}

const DATA_DIR = path.resolve(process.cwd(), '.arthapulse_data');

function ensureDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch {
    // Ignore
  }
}

function readJson<T>(filename: string, fallback: T): T {
  try {
    const p = path.join(DATA_DIR, filename);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filename: string, data: unknown) {
  try {
    ensureDir();
    fs.writeFileSync(path.join(DATA_DIR, filename), JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Ignore disk write issues
  }
}

export function recordFiiDii(point: Omit<FiiDiiHistoryPoint, 'savedAt'>): FiiDiiHistoryPoint[] {
  const list = readJson<FiiDiiHistoryPoint[]>('fii_dii_history.json', []);
  const idx = list.findIndex((x) => x.date === point.date);
  const full: FiiDiiHistoryPoint = { ...point, savedAt: new Date().toISOString() };
  if (idx >= 0) {
    list[idx] = full;
  } else {
    list.push(full);
  }
  const trimmed = list.slice(-60);
  writeJson('fii_dii_history.json', trimmed);
  return trimmed;
}

export function getFiiDiiHistory(): FiiDiiHistoryPoint[] {
  return readJson<FiiDiiHistoryPoint[]>('fii_dii_history.json', []);
}

export function recordOiSnapshot(symbol: string, point: IntradayOiPoint): IntradayOiPoint[] {
  const safeSym = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const filename = `oi_history_${safeSym}.json`;
  const list = readJson<IntradayOiPoint[]>(filename, []);
  const last = list[list.length - 1];
  // Save at most once every 45s unless spot or straddle changed meaningfully
  if (
    !last ||
    point.ts - last.ts >= 45_000 ||
    Math.abs(point.spot - last.spot) >= 5 ||
    (point.atmStraddle != null && last.atmStraddle != null && Math.abs(point.atmStraddle - last.atmStraddle) >= 1)
  ) {
    list.push(point);
    const trimmed = list.slice(-240);
    writeJson(filename, trimmed);
    return trimmed;
  }
  return list;
}

export function getOiHistory(symbol: string): IntradayOiPoint[] {
  const safeSym = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return readJson<IntradayOiPoint[]>(`oi_history_${safeSym}.json`, []);
}
