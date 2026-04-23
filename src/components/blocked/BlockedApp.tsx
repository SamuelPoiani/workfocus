import { useEffect, useState } from 'react';

import { getSessionMessage } from '../../lib/free-session';
import { getScheduleState } from '../../lib/schedule';
import { buildFreeSessionStatus, getSessionSnapshot } from '../../lib/session';
import { getSettings } from '../../lib/storage';
import type { FreeSessionStatus, FocusSettings, ScheduleState, StartFreeSessionResponse } from '../../lib/types';
import { Button } from '../Button';
import { CreditStepper } from '../CreditStepper';
import { Icon } from '../Icon';
import { Panel } from '../Panel';

type BlockedViewState = {
  freeSessionStatus: FreeSessionStatus;
  scheduleState: ScheduleState;
  settings: FocusSettings;
};

const currentUrl = new URL(window.location.href);
const blockedTarget = currentUrl.searchParams.get('target') ?? '';

async function loadBlockedViewState(): Promise<BlockedViewState> {
  const settings = await getSettings();
  const scheduleState = getScheduleState(settings);
  const sessionSnapshot = await getSessionSnapshot();
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot);

  return {
    freeSessionStatus,
    scheduleState,
    settings
  };
}

function formatTarget(rawTarget: string): string {
  try {
    return new URL(rawTarget).hostname;
  } catch {
    return rawTarget || 'This site';
  }
}

function tryAgain(): void {
  if (!blockedTarget) {
    return;
  }

  window.location.href = blockedTarget;
}

export function BlockedApp() {
  const [feedback, setFeedback] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [selectedCredits, setSelectedCredits] = useState(1);
  const [viewState, setViewState] = useState<BlockedViewState | null>(null);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const nextState = await loadBlockedViewState();

      if (!cancelled) {
        setViewState(nextState);
      }
    };

    void render();

    const handleStorageChange: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (_, areaName) => {
      if (areaName === 'sync' || areaName === 'local') {
        void render();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  useEffect(() => {
    if (!viewState) {
      return;
    }

    setSelectedCredits((current) => Math.min(Math.max(current, 1), Math.max(viewState.freeSessionStatus.remainingSessions, 1)));
    setFeedback('');
    setIsStarting(false);
  }, [viewState]);

  if (!viewState) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-6">
        <Panel className="w-full max-w-[560px] p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-app-border-strong bg-app-surface-2">
              <Icon className="h-8 w-8" name="block" />
            </div>
            <div>
              <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">WorkFocus</p>
              <h1 className="m-0 text-4xl font-extrabold tracking-[-0.04em]">Loading</h1>
            </div>
          </div>
        </Panel>
      </main>
    );
  }

  const { freeSessionStatus, scheduleState, settings } = viewState;
  const canStartSession =
    settings.setupComplete &&
    scheduleState.active &&
    !freeSessionStatus.active &&
    freeSessionStatus.remainingSessions > 0;
  const totalMinutes = selectedCredits * settings.freeSessionMinutes;

  const handleStartSession = async () => {
    setIsStarting(true);
    setFeedback('');

    try {
      const response = await chrome.runtime.sendMessage({
        creditsToUse: selectedCredits,
        type: 'start-free-session'
      }) as StartFreeSessionResponse | undefined;

      if (response?.ok) {
        tryAgain();
        return;
      }

      if (response) {
        setFeedback(getSessionMessage(response));
      }
    } catch {
      setFeedback('Unable to start free time right now.');
    }

    setIsStarting(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-6">
      <Panel className="w-full max-w-[560px] p-6 sm:p-7">
        <div className="flex justify-end">
          <button
            aria-label="Settings"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-app-border bg-app-surface-2 text-app-muted-strong transition hover:-translate-y-0.5 hover:border-app-border-strong hover:bg-[#1a1a1a]"
            onClick={() => {
              void chrome.runtime.openOptionsPage();
            }}
            type="button"
          >
            <Icon className="h-5 w-5" name="settings" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-[28px] border border-[rgba(255,154,154,0.18)] bg-app-danger-bg text-app-danger">
            <Icon className="h-11 w-11" name="block" />
          </div>
          <p className="mt-4 rounded-full border border-app-border bg-app-surface-2 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">
            Blocked
          </p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] text-app-text sm:text-[2.8rem]">{formatTarget(blockedTarget)}</h1>
          <p className="mt-3 max-w-md text-sm text-app-muted">Unavailable for this focus block.</p>
        </div>

        <div className="mt-6 flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-app-border bg-app-surface-2 px-4 py-3 text-sm text-app-muted-strong">
            <Icon className="h-4 w-4" name="break" />
            <span>{freeSessionStatus.remainingSessions}/{settings.freeSessionCountPerDay} breaks</span>
          </div>
        </div>

        {canStartSession ? (
          <CreditStepper
            className="mt-6 justify-items-center"
            max={freeSessionStatus.remainingSessions}
            minutesPerCredit={settings.freeSessionMinutes}
            onChange={(nextValue) => {
              setSelectedCredits(nextValue);
              setFeedback('');
            }}
            value={selectedCredits}
          />
        ) : null}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {canStartSession ? (
            <Button disabled={isStarting} onClick={() => {
              void handleStartSession();
            }}>
              <Icon className="h-4 w-4" name="break" />
              <span>{isStarting ? 'Starting...' : `Use ${totalMinutes}m break`}</span>
            </Button>
          ) : null}
          <Button onClick={tryAgain} variant="secondary">
            <Icon className="h-4 w-4" name="refresh" />
            <span>Try again</span>
          </Button>
        </div>

        {feedback ? <p className="mt-4 text-center text-sm text-app-muted">{feedback}</p> : null}
      </Panel>
    </main>
  );
}
