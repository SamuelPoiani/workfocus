import { SESSION_STATE_KEY } from './constants';
import type { FocusSettings, FreeSessionStatus, SessionSnapshot } from './types';

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function sanitizeSessionSnapshot(value: unknown): SessionSnapshot {
  const candidate = typeof value === 'object' && value !== null ? (value as Partial<SessionSnapshot>) : {};

  return {
    activeSessionUntil: typeof candidate.activeSessionUntil === 'string' ? candidate.activeSessionUntil : null,
    lastResetDate: typeof candidate.lastResetDate === 'string' ? candidate.lastResetDate : '',
    usedSessionsToday:
      typeof candidate.usedSessionsToday === 'number' && Number.isFinite(candidate.usedSessionsToday)
        ? Math.max(0, Math.floor(candidate.usedSessionsToday))
        : 0
  };
}

function normalizeSessionSnapshot(snapshot: SessionSnapshot, now: Date): SessionSnapshot {
  const normalized: SessionSnapshot = {
    ...snapshot,
    lastResetDate: getLocalDateKey(now)
  };

  if (snapshot.lastResetDate !== normalized.lastResetDate) {
    normalized.usedSessionsToday = 0;
  }

  const activeUntil = parseIsoDate(normalized.activeSessionUntil);

  if (!activeUntil || activeUntil.getTime() <= now.getTime()) {
    normalized.activeSessionUntil = null;
  }

  return normalized;
}

export function buildFreeSessionStatus(
  settings: FocusSettings,
  snapshot: SessionSnapshot,
  now: Date = new Date()
): FreeSessionStatus {
  const activeUntil = parseIsoDate(snapshot.activeSessionUntil);
  const active = Boolean(activeUntil && activeUntil.getTime() > now.getTime());
  const remainingSessions = Math.max(settings.freeSessionCountPerDay - snapshot.usedSessionsToday, 0);

  return {
    active,
    activeUntil: active ? activeUntil : null,
    remainingSessions,
    usedSessionsToday: snapshot.usedSessionsToday
  };
}

export async function getSessionSnapshot(now: Date = new Date()): Promise<SessionSnapshot> {
  const result = await chrome.storage.local.get(SESSION_STATE_KEY);
  const sanitized = sanitizeSessionSnapshot(result[SESSION_STATE_KEY]);
  const normalized = normalizeSessionSnapshot(sanitized, now);

  if (JSON.stringify(sanitized) !== JSON.stringify(normalized)) {
    await chrome.storage.local.set({
      [SESSION_STATE_KEY]: normalized
    });
  }

  return normalized;
}

export async function saveSessionSnapshot(snapshot: SessionSnapshot): Promise<SessionSnapshot> {
  const normalized = normalizeSessionSnapshot(snapshot, new Date());

  await chrome.storage.local.set({
    [SESSION_STATE_KEY]: normalized
  });

  return normalized;
}
