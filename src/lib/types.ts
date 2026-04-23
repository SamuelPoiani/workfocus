export type FocusSettings = {
  schemaVersion: 1;
  setupComplete: boolean;
  startTime: string;
  endTime: string;
  freeSessionCountPerDay: number;
  freeSessionMinutes: number;
  customDomains: string[];
};

export type ScheduleState = {
  active: boolean;
  nextTransition: Date | null;
};

export type SessionSnapshot = {
  lastResetDate: string;
  usedSessionsToday: number;
  activeSessionUntil: string | null;
};

export type FreeSessionStatus = {
  active: boolean;
  activeUntil: Date | null;
  remainingSessions: number;
  usedSessionsToday: number;
};

export type StartFreeSessionResponse = {
  ok: boolean;
  reason?: 'already_active' | 'disabled' | 'no_sessions' | 'not_ready' | 'outside_schedule';
  remainingSessions: number;
  activeUntil: string | null;
};

export type FreeSessionOverlayStateResponse = {
  activeUntil: string | null;
  freeSessionMinutes: number;
  remainingSessions: number;
  shouldPrompt: boolean;
};
