import { DEFAULT_SETTINGS, LEGACY_PRESET_DEFINITIONS, SETTINGS_KEY } from './constants';
import { dedupeDomains } from './domains';
import type { FocusSettings } from './types';

function sanitizeInteger(value: unknown, fallback: number, minimum: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(minimum, Math.floor(value));
}

function getLegacyPresetDomains(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const legacyDomains: string[] = [];

  for (const preset of value) {
    if (typeof preset !== 'string') {
      continue;
    }

    legacyDomains.push(...(LEGACY_PRESET_DEFINITIONS[preset] ?? []));
  }

  return legacyDomains;
}

export function sanitizeSettings(value: unknown): FocusSettings {
  const candidate = typeof value === 'object' && value !== null ? (value as Partial<FocusSettings>) : {};
  const legacyPresetDomains = getLegacyPresetDomains((candidate as { enabledPresets?: unknown }).enabledPresets);

  return {
    customDomains: dedupeDomains([
      ...(Array.isArray(candidate.customDomains) ? candidate.customDomains : []),
      ...legacyPresetDomains
    ]),
    endTime: typeof candidate.endTime === 'string' ? candidate.endTime : DEFAULT_SETTINGS.endTime,
    freeSessionCountPerDay: sanitizeInteger(
      candidate.freeSessionCountPerDay,
      DEFAULT_SETTINGS.freeSessionCountPerDay,
      0
    ),
    freeSessionMinutes: sanitizeInteger(candidate.freeSessionMinutes, DEFAULT_SETTINGS.freeSessionMinutes, 1),
    schemaVersion: 1,
    setupComplete: Boolean(candidate.setupComplete),
    startTime: typeof candidate.startTime === 'string' ? candidate.startTime : DEFAULT_SETTINGS.startTime
  };
}

export async function getSettings(): Promise<FocusSettings> {
  const result = await chrome.storage.sync.get(SETTINGS_KEY);
  return sanitizeSettings(result[SETTINGS_KEY]);
}

export async function ensureSettingsInitialized(): Promise<FocusSettings> {
  const result = await chrome.storage.sync.get(SETTINGS_KEY);

  if (result[SETTINGS_KEY] === undefined) {
    await chrome.storage.sync.set({
      [SETTINGS_KEY]: DEFAULT_SETTINGS
    });

    return DEFAULT_SETTINGS;
  }

  const sanitized = sanitizeSettings(result[SETTINGS_KEY]);
  const serializedStored = JSON.stringify(result[SETTINGS_KEY]);
  const serializedSanitized = JSON.stringify(sanitized);

  if (serializedStored !== serializedSanitized) {
    await chrome.storage.sync.set({
      [SETTINGS_KEY]: sanitized
    });
  }

  return sanitized;
}

export async function saveSettings(settings: FocusSettings): Promise<FocusSettings> {
  const sanitized = sanitizeSettings(settings);
  await chrome.storage.sync.set({
    [SETTINGS_KEY]: sanitized
  });
  return sanitized;
}
