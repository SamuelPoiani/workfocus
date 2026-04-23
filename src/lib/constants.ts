import type { FocusSettings } from './types';

export const SETTINGS_KEY = 'focusSettings';
export const SESSION_STATE_KEY = 'freeSessionState';
export const BLOCKING_ALARM_NAME = 'workfocus-next-transition';
export const BLOCKED_WEEKDAY_LABEL = 'Mon-Fri';
export const BLOCKED_PAGE_PATH = 'blocked.html';

export const DEFAULT_SETTINGS: FocusSettings = {
  customDomains: [],
  endTime: '17:00',
  freeSessionCountPerDay: 2,
  freeSessionMinutes: 10,
  schemaVersion: 1,
  setupComplete: false,
  startTime: '09:00'
};

export const LEGACY_PRESET_DEFINITIONS: Record<string, string[]> = {
  x: ['x.com', 'twitter.com'],
  youtube: ['youtube.com', 'youtu.be']
};
