import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import { BLOCKED_WEEKDAY_LABEL } from '../../lib/constants';
import { describeBlockedSources } from '../../lib/domains';
import { getSessionMessage } from '../../lib/free-session';
import { formatClockTime, formatTransitionLabel, getScheduleState } from '../../lib/schedule';
import { buildFreeSessionStatus, getSessionSnapshot } from '../../lib/session';
import { getSettings } from '../../lib/storage';
import type { FreeSessionStatus, FocusSettings, ScheduleState, StartFreeSessionResponse } from '../../lib/types';
import { Button } from '../Button';
import { CreditStepper } from '../CreditStepper';
import { Icon } from '../Icon';
import { Panel } from '../Panel';

type PopupViewState = {
  freeSessionStatus: FreeSessionStatus;
  now: Date;
  scheduleState: ScheduleState;
  settings: FocusSettings;
};

type FactPillProps = {
  children: ReactNode;
  icon: 'break' | 'clock' | 'globe';
};

const STATE_TONE_CLASSES = {
  danger: 'border-[rgba(255,154,154,0.18)] bg-app-danger-bg text-app-danger',
  neutral: 'border-app-border-strong bg-app-surface-2 text-app-text',
  success: 'border-[rgba(200,232,206,0.22)] bg-app-success-bg text-app-success',
  warning: 'border-[rgba(241,201,123,0.22)] bg-app-warning-bg text-app-warning'
} as const;

async function loadPopupViewState(now: Date): Promise<PopupViewState> {
  const settings = await getSettings();
  const scheduleState = getScheduleState(settings, now);
  const sessionSnapshot = await getSessionSnapshot(now);
  const freeSessionStatus = buildFreeSessionStatus(settings, sessionSnapshot, now);

  return {
    freeSessionStatus,
    now,
    scheduleState,
    settings
  };
}

function FactPill({ children, icon }: FactPillProps) {
  return (
    <div className="inline-flex min-w-0 items-center gap-2 rounded-2xl border border-app-border bg-app-surface-2 px-3 py-2 text-sm text-app-muted-strong">
      <Icon className="h-4 w-4" name={icon} />
      <span className="truncate">{children}</span>
    </div>
  );
}

function LoadingPanel() {
  return (
    <div className="w-[360px] p-3">
      <Panel className="p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-app-border-strong bg-app-surface-2">
            <Icon className="h-7 w-7" name="focus" />
          </div>
          <div>
            <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">WorkFocus</p>
            <h1 className="m-0 text-[30px] font-extrabold tracking-[-0.04em]">Loading</h1>
          </div>
        </div>
      </Panel>
    </div>
  );
}

export function PopupApp() {
  const [feedback, setFeedback] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const [selectedCredits, setSelectedCredits] = useState(1);
  const [viewState, setViewState] = useState<PopupViewState | null>(null);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const nextState = await loadPopupViewState(new Date());

      if (!cancelled) {
        setViewState(nextState);
      }
    };

    void render();

    const refreshHandle = window.setInterval(() => {
      void render();
    }, 30_000);

    const handleStorageChange: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (_, areaName) => {
      if (areaName === 'sync' || areaName === 'local') {
        void render();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);

    return () => {
      cancelled = true;
      window.clearInterval(refreshHandle);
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
    return <LoadingPanel />;
  }

  const { freeSessionStatus, now, scheduleState, settings } = viewState;

  if (!settings.setupComplete) {
    return (
      <div className="w-[360px] p-3">
        <Panel className="p-5">
          <div className="flex items-start gap-4">
            <div className={[ 'flex h-14 w-14 items-center justify-center rounded-[18px] border', STATE_TONE_CLASSES.warning ].join(' ')}>
              <Icon className="h-7 w-7" name="focus" />
            </div>
            <div>
              <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">WorkFocus</p>
              <h1 className="m-0 text-[30px] font-extrabold tracking-[-0.04em]">Setup</h1>
            </div>
          </div>
          <p className="mt-4 text-sm text-app-muted">Schedule missing.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => {
              void chrome.runtime.openOptionsPage();
            }}>
              <Icon className="h-4 w-4" name="settings" />
              <span>Setup</span>
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  const canStartSession = !freeSessionStatus.active && scheduleState.active && freeSessionStatus.remainingSessions > 0;
  const stateTone = freeSessionStatus.active ? 'success' : scheduleState.active ? 'danger' : 'neutral';
  const stateIcon = freeSessionStatus.active ? 'break' : scheduleState.active ? 'block' : 'focus';
  const eyebrow = freeSessionStatus.active ? 'Free time' : scheduleState.active ? 'Focus block' : 'Open window';
  const titleText = freeSessionStatus.active ? 'Break active' : scheduleState.active ? 'Locked in' : 'Available';

  let copyText = 'No upcoming focus window.';

  if (freeSessionStatus.active && freeSessionStatus.activeUntil) {
    copyText = `Paused until ${formatClockTime(freeSessionStatus.activeUntil)}.`;
  } else if (scheduleState.nextTransition) {
    copyText = scheduleState.active
      ? `Blocked until ${formatTransitionLabel(scheduleState.nextTransition, now)}.`
      : `Next block ${formatTransitionLabel(scheduleState.nextTransition, now)}.`;
  }

  const totalMinutes = selectedCredits * settings.freeSessionMinutes;

  const handleStartSession = async () => {
    setIsStarting(true);

    const response = await chrome.runtime.sendMessage({
      creditsToUse: selectedCredits,
      type: 'start-free-session'
    }) as StartFreeSessionResponse;

    if (!response.ok) {
      setFeedback(getSessionMessage(response));
      setIsStarting(false);
      return;
    }

    setFeedback('');
    setViewState(await loadPopupViewState(new Date()));
  };

  return (
    <div className="w-[360px] p-3">
      <Panel className="p-5">
        <div className="flex items-start gap-4">
          <div className={[
            'flex h-14 w-14 items-center justify-center rounded-[18px] border',
            STATE_TONE_CLASSES[stateTone]
          ].join(' ')}>
            <Icon className="h-7 w-7" name={stateIcon} />
          </div>
          <div className="min-w-0">
            <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">{eyebrow}</p>
            <h1 className="m-0 text-[30px] font-extrabold tracking-[-0.04em]">{titleText}</h1>
          </div>
        </div>

        <p className="mt-4 text-sm text-app-muted">{copyText}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <FactPill icon="clock">{BLOCKED_WEEKDAY_LABEL} · {settings.startTime}-{settings.endTime}</FactPill>
          <FactPill icon="break">{freeSessionStatus.remainingSessions}/{settings.freeSessionCountPerDay} · {settings.freeSessionMinutes}m</FactPill>
          <FactPill icon="globe">{describeBlockedSources(settings)}</FactPill>
        </div>

        {canStartSession ? (
          <CreditStepper
            className="mt-4"
            max={freeSessionStatus.remainingSessions}
            minutesPerCredit={settings.freeSessionMinutes}
            onChange={(nextValue) => {
              setSelectedCredits(nextValue);
              setFeedback('');
            }}
            value={selectedCredits}
          />
        ) : null}

        <div className="mt-4 flex flex-wrap gap-3">
          {canStartSession ? (
            <Button disabled={isStarting} onClick={() => {
              void handleStartSession();
            }}>
              <Icon className="h-4 w-4" name="break" />
              <span>{isStarting ? 'Starting...' : `Start ${totalMinutes}m`}</span>
            </Button>
          ) : null}
          <Button onClick={() => {
            void chrome.runtime.openOptionsPage();
          }} variant="secondary">
            <Icon className="h-4 w-4" name="settings" />
            <span>Settings</span>
          </Button>
        </div>

        {feedback ? <p className="mt-3 text-sm text-app-muted">{feedback}</p> : null}
      </Panel>
    </div>
  );
}
