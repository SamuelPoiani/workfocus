import { BLOCKED_PAGE_PATH, BLOCKING_ALARM_NAME, SETTINGS_KEY } from '../lib/constants';
import { getBlockedDomains, getBlockedUrlMatch } from '../lib/domains';
import { clearBlockingRules, replaceBlockingRules } from '../lib/rules';
import { formatClockTime, formatTransitionLabel, getScheduleState } from '../lib/schedule';
import { buildFreeSessionStatus, getSessionSnapshot, saveSessionSnapshot } from '../lib/session';
import { ensureSettingsInitialized, getSettings } from '../lib/storage';
import type {
  FocusSettings,
  FreeSessionStatus,
  FreeSessionOverlayStateResponse,
  ScheduleState,
  StartFreeSessionResponse
} from '../lib/types';

type CurrentFocusState = {
  blockedDomains: string[];
  freeSessionStatus: FreeSessionStatus;
  scheduleState: ScheduleState;
  settings: FocusSettings;
};

let syncQueue: Promise<void> = Promise.resolve();

function getRequestedCreditCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }

  return Math.max(1, Math.floor(value));
}

function shouldBlockSites(state: CurrentFocusState): boolean {
  return (
    state.settings.setupComplete &&
    state.blockedDomains.length > 0 &&
    state.scheduleState.active &&
    !state.freeSessionStatus.active
  );
}

function getNextWakeTime(state: CurrentFocusState): Date | null {
  const candidates = [state.scheduleState.nextTransition, state.freeSessionStatus.activeUntil]
    .filter((candidate): candidate is Date => candidate instanceof Date)
    .sort((left, right) => left.getTime() - right.getTime());

  return candidates[0] ?? null;
}

async function getCurrentFocusState(now: Date = new Date()): Promise<CurrentFocusState> {
  const settings = await getSettings();
  const blockedDomains = getBlockedDomains(settings);
  const scheduleState = getScheduleState(settings, now);
  const sessionSnapshot = await getSessionSnapshot(now);
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot, now);

  return {
    blockedDomains,
    freeSessionStatus,
    scheduleState,
    settings
  };
}

function buildBlockedPageUrl(targetUrl: string): string {
  const blockedPageUrl = new URL(chrome.runtime.getURL(BLOCKED_PAGE_PATH));
  blockedPageUrl.searchParams.set('target', targetUrl);
  return blockedPageUrl.toString();
}

async function redirectTabIfBlocked(tabId: number, url: string, state?: CurrentFocusState): Promise<void> {
  const currentState = state ?? (await getCurrentFocusState());

  if (!shouldBlockSites(currentState)) {
    return;
  }

  const blockedDomain = getBlockedUrlMatch(url, currentState.blockedDomains);

  if (!blockedDomain) {
    return;
  }

  try {
    await chrome.tabs.update(tabId, {
      url: buildBlockedPageUrl(url)
    });
  } catch (error) {
    console.error(`WorkFocus failed to redirect blocked tab for ${blockedDomain}.`, error);
  }
}

async function enforceBlockedTabs(): Promise<void> {
  const currentState = await getCurrentFocusState();

  if (!shouldBlockSites(currentState)) {
    return;
  }

  const tabs = await chrome.tabs.query({});

  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.id === undefined) {
        return;
      }

      const candidateUrl = tab.pendingUrl ?? tab.url;

      if (!candidateUrl) {
        return;
      }

      await redirectTabIfBlocked(tab.id, candidateUrl, currentState);
    })
  );
}

async function updateActionState(): Promise<void> {
  const currentState = await getCurrentFocusState();
  const { blockedDomains, freeSessionStatus, scheduleState, settings } = currentState;

  if (!settings.setupComplete) {
    await chrome.action.setBadgeBackgroundColor({ color: '#d97706' });
    await chrome.action.setBadgeText({ text: '?' });
    await chrome.action.setTitle({ title: 'WorkFocus: finish setup to start blocking.' });
    return;
  }

  if (freeSessionStatus.active) {
    const activeUntilTitle = freeSessionStatus.activeUntil
      ? `WorkFocus: free time until ${formatClockTime(freeSessionStatus.activeUntil)}.`
      : 'WorkFocus: free time is active.';

    await chrome.action.setBadgeBackgroundColor({ color: '#2563eb' });
    await chrome.action.setBadgeText({ text: 'FT' });
    await chrome.action.setTitle({ title: activeUntilTitle });
    return;
  }

  if (scheduleState.active) {
    const nextTitle = scheduleState.nextTransition
      ? `WorkFocus: blocking until ${formatClockTime(scheduleState.nextTransition)}.`
      : 'WorkFocus: blocking is active.';

    await chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
    await chrome.action.setBadgeText({ text: 'ON' });
    await chrome.action.setTitle({ title: nextTitle });
    return;
  }

  const idleTitle = blockedDomains.length === 0
    ? 'WorkFocus: no blocked sites are configured.'
    : scheduleState.nextTransition
      ? `WorkFocus: next block starts ${formatTransitionLabel(scheduleState.nextTransition)}.`
      : 'WorkFocus: blocking is idle.';

  await chrome.action.setBadgeBackgroundColor({ color: '#0f766e' });
  await chrome.action.setBadgeText({ text: 'OFF' });
  await chrome.action.setTitle({ title: idleTitle });
}

async function scheduleNextAlarm(nextWakeTime: Date | null): Promise<void> {
  await chrome.alarms.clear(BLOCKING_ALARM_NAME);

  if (!nextWakeTime) {
    return;
  }

  await chrome.alarms.create(BLOCKING_ALARM_NAME, {
    when: nextWakeTime.getTime()
  });
}

async function syncBlockingState(): Promise<void> {
  const settings = await ensureSettingsInitialized();
  const blockedDomains = getBlockedDomains(settings);
  const scheduleState = getScheduleState(settings);
  const sessionSnapshot = await getSessionSnapshot();
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot);
  const currentState: CurrentFocusState = {
    blockedDomains,
    freeSessionStatus,
    scheduleState,
    settings
  };

  if (!shouldBlockSites(currentState)) {
    await clearBlockingRules();
  } else {
    await replaceBlockingRules(blockedDomains);
    await enforceBlockedTabs();
  }

  await scheduleNextAlarm(settings.setupComplete ? getNextWakeTime(currentState) : null);
  await updateActionState();
}

async function activateFreeSession(mode: 'continue' | 'start', creditsToUse: number): Promise<StartFreeSessionResponse> {
  const now = new Date();
  const settings = await ensureSettingsInitialized();
  const sessionSnapshot = await getSessionSnapshot(now);
  const scheduleState = getScheduleState(settings, now);
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot, now);

  if (!settings.setupComplete) {
    return { activeUntil: null, ok: false, reason: 'not_ready', remainingSessions: freeSessionStatus.remainingSessions };
  }

  if (settings.freeSessionCountPerDay <= 0) {
    return { activeUntil: null, ok: false, reason: 'disabled', remainingSessions: freeSessionStatus.remainingSessions };
  }

  if (mode === 'start' && freeSessionStatus.active) {
    return {
      activeUntil: freeSessionStatus.activeUntil?.toISOString() ?? null,
      ok: false,
      reason: 'already_active',
      remainingSessions: freeSessionStatus.remainingSessions
    };
  }

  if (!scheduleState.active) {
    return { activeUntil: null, ok: false, reason: 'outside_schedule', remainingSessions: freeSessionStatus.remainingSessions };
  }

  if (freeSessionStatus.remainingSessions < creditsToUse) {
    return {
      activeUntil: null,
      ok: false,
      reason: 'no_sessions',
      remainingSessions: freeSessionStatus.remainingSessions
    };
  }

  const sessionStartTime =
    mode === 'continue' && freeSessionStatus.active && freeSessionStatus.activeUntil
      ? freeSessionStatus.activeUntil
      : now;
  const activeUntil = new Date(sessionStartTime.getTime() + settings.freeSessionMinutes * creditsToUse * 60_000);

  await saveSessionSnapshot({
    ...sessionSnapshot,
    activeSessionUntil: activeUntil.toISOString(),
    usedSessionsToday: sessionSnapshot.usedSessionsToday + creditsToUse
  });

  await runSync(mode === 'start' ? 'startFreeSession' : 'continueFreeSession');

  return {
    activeUntil: activeUntil.toISOString(),
    ok: true,
    remainingSessions: freeSessionStatus.remainingSessions - creditsToUse
  };
}

async function startFreeSession(creditsToUse: number): Promise<StartFreeSessionResponse> {
  return activateFreeSession('start', creditsToUse);
}

async function continueFreeSession(creditsToUse: number): Promise<StartFreeSessionResponse> {
  return activateFreeSession('continue', creditsToUse);
}

async function getFreeSessionOverlayState(
  url: string,
  now: Date = new Date()
): Promise<FreeSessionOverlayStateResponse> {
  const settings = await ensureSettingsInitialized();
  const scheduleState = getScheduleState(settings, now);
  const sessionSnapshot = await getSessionSnapshot(now);
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot, now);
  const blockedDomain = getBlockedUrlMatch(url, getBlockedDomains(settings));

  return {
    activeUntil: freeSessionStatus.activeUntil?.toISOString() ?? null,
    freeSessionMinutes: settings.freeSessionMinutes,
    remainingSessions: freeSessionStatus.remainingSessions,
    shouldPrompt: Boolean(
      settings.setupComplete &&
      blockedDomain &&
      scheduleState.active &&
      freeSessionStatus.active &&
      freeSessionStatus.remainingSessions > 0
    )
  };
}

async function runSync(reason: string): Promise<void> {
  const nextSync = syncQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        await syncBlockingState();
      } catch (error) {
        console.error(`WorkFocus sync failed during ${reason}.`, error);
      }
    });

  syncQueue = nextSync;
  await nextSync;
}

chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    await ensureSettingsInitialized();

    if (details.reason === 'install') {
      await chrome.runtime.openOptionsPage();
    }

    await runSync(`onInstalled:${details.reason}`);
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void runSync('onStartup');
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== BLOCKING_ALARM_NAME) {
    return;
  }

  void runSync('onAlarm');
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'start-free-session') {
    const creditsToUse = getRequestedCreditCount(message.creditsToUse);
    console.log('[WorkFocus] start-free-session message received in service worker');
    startFreeSession(creditsToUse)
      .then((response) => {
        console.log('[WorkFocus] startFreeSession resolved:', response);
        sendResponse(response);
      })
      .catch((err) => {
        console.error('[WorkFocus] startFreeSession error:', err);
        sendResponse({ ok: false, reason: 'not_ready', remainingSessions: 0, activeUntil: null });
      });
    return true;
  }

  if (message?.type === 'continue-free-session') {
    const creditsToUse = getRequestedCreditCount(message.creditsToUse);

    continueFreeSession(creditsToUse)
      .then((response) => {
        sendResponse(response);
      })
      .catch(() => {
        sendResponse({ ok: false, reason: 'not_ready', remainingSessions: 0, activeUntil: null });
      });
    return true;
  }

  if (message?.type === 'get-free-session-overlay-state') {
    const url = typeof message.url === 'string' ? message.url : '';

    getFreeSessionOverlayState(url)
      .then((response) => {
        sendResponse(response);
      })
      .catch(() => {
        sendResponse({ activeUntil: null, freeSessionMinutes: 0, remainingSessions: 0, shouldPrompt: false });
      });
    return true;
  }

  return undefined;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  const candidateUrl = changeInfo.url;

  if (!candidateUrl) {
    return;
  }

  void redirectTabIfBlocked(tabId, candidateUrl);
});

chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  if (details.frameId !== 0) {
    return;
  }

  void redirectTabIfBlocked(details.tabId, details.url);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'sync' || !(SETTINGS_KEY in changes)) {
    return;
  }

  void runSync('storage.onChanged');
});

void runSync('service-worker-load');
