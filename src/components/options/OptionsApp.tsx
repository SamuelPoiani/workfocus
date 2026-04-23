import { useEffect, useRef, useState } from 'react';

import { BLOCKED_WEEKDAY_LABEL } from '../../lib/constants';
import { normalizeDomainInput } from '../../lib/domains';
import { hasUsableSchedule } from '../../lib/schedule';
import { getSettings, saveSettings } from '../../lib/storage';
import type { FocusSettings } from '../../lib/types';
import { Button } from '../Button';
import { Icon } from '../Icon';
import { Panel } from '../Panel';

type FormState = {
  customDomains: string[];
  endTime: string;
  freeSessionCountPerDay: string;
  freeSessionMinutes: string;
  startTime: string;
};

type StatusTone = 'error' | 'neutral' | 'success';

type StatusState = {
  message: string;
  tone: StatusTone;
};

const INPUT_CLASS =
  'w-full rounded-2xl border border-app-border bg-[#0b0b0b] px-4 py-4 text-base text-app-text placeholder:text-[#666] outline-none transition focus:border-[#484848] focus:ring-2 focus:ring-white/15';

function parseWholeNumber(value: string, minimum: number): number | null {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isFinite(parsed) || parsed < minimum) {
    return null;
  }

  return parsed;
}

function toFormState(settings: FocusSettings): FormState {
  return {
    customDomains: [...settings.customDomains],
    endTime: settings.endTime,
    freeSessionCountPerDay: `${settings.freeSessionCountPerDay}`,
    freeSessionMinutes: `${settings.freeSessionMinutes}`,
    startTime: settings.startTime
  };
}

function getStatusClassName(tone: StatusTone): string {
  switch (tone) {
    case 'error':
      return 'border-[rgba(255,154,154,0.18)] bg-app-danger-bg text-app-danger';
    case 'success':
      return 'border-[rgba(200,232,206,0.22)] bg-app-success-bg text-app-success';
    default:
      return 'border-app-border bg-app-surface-2 text-app-muted';
  }
}

export function OptionsApp() {
  const saveFeedbackTimerRef = useRef<number | null>(null);
  const [domainInput, setDomainInput] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState<FocusSettings | null>(null);
  const [status, setStatus] = useState<StatusState>({ message: 'Loading settings...', tone: 'neutral' });

  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      const loadedSettings = await getSettings();

      if (cancelled) {
        return;
      }

      setSettings(loadedSettings);
      setForm(toFormState(loadedSettings));
      setStatus({
        message: loadedSettings.setupComplete ? 'Ready.' : 'Complete setup and save.',
        tone: 'neutral'
      });
    };

    void boot();

    return () => {
      cancelled = true;

      if (saveFeedbackTimerRef.current !== null) {
        window.clearTimeout(saveFeedbackTimerRef.current);
      }
    };
  }, []);

  if (!settings || !form) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[920px] items-center px-4 py-7 sm:px-6">
        <Panel className="w-full p-6">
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
      </main>
    );
  }

  const showSavedFeedback = () => {
    setIsSaved(true);

    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
    }

    saveFeedbackTimerRef.current = window.setTimeout(() => {
      setIsSaved(false);
      saveFeedbackTimerRef.current = null;
    }, 1600);
  };

  const updateForm = (updates: Partial<FormState>) => {
    setForm((current) => (current ? { ...current, ...updates } : current));
  };

  const tryAddDomain = () => {
    const normalized = normalizeDomainInput(domainInput);

    if (!normalized) {
      setStatus({ message: 'Enter a valid domain like x.com.', tone: 'error' });
      return;
    }

    if (form.customDomains.includes(normalized)) {
      setStatus({ message: `${normalized} is already on the list.`, tone: 'error' });
      return;
    }

    updateForm({ customDomains: [...form.customDomains, normalized] });
    setDomainInput('');
    setStatus({ message: `${normalized} added. Save to apply.`, tone: 'neutral' });
  };

  const removeDomain = (domain: string) => {
    updateForm({ customDomains: form.customDomains.filter((entry) => entry !== domain) });
    setStatus({ message: `${domain} removed. Save to apply.`, tone: 'neutral' });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const freeSessionCountPerDay = parseWholeNumber(form.freeSessionCountPerDay, 0);
    const freeSessionMinutes = parseWholeNumber(form.freeSessionMinutes, 1);

    if (freeSessionCountPerDay === null) {
      setStatus({ message: 'Sessions per day must be 0 or higher.', tone: 'error' });
      return;
    }

    if (freeSessionMinutes === null) {
      setStatus({ message: 'Minutes per session must be at least 1.', tone: 'error' });
      return;
    }

    const nextSettings: FocusSettings = {
      customDomains: form.customDomains,
      endTime: form.endTime,
      freeSessionCountPerDay,
      freeSessionMinutes,
      schemaVersion: 1,
      setupComplete: true,
      startTime: form.startTime
    };

    if (nextSettings.customDomains.length === 0) {
      setStatus({ message: 'Add at least one blocked site.', tone: 'error' });
      return;
    }

    if (!hasUsableSchedule(nextSettings)) {
      setStatus({ message: 'Use a valid start and end time. They cannot be the same.', tone: 'error' });
      return;
    }

    setIsSaving(true);

    try {
      const savedSettings = await saveSettings(nextSettings);
      setSettings(savedSettings);
      setForm(toFormState(savedSettings));
      showSavedFeedback();
      setStatus({ message: 'Saved just now.', tone: 'success' });
    } catch {
      setStatus({ message: 'Unable to save settings right now.', tone: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="mx-auto grid w-full max-w-[920px] gap-4 px-4 py-7 sm:px-6">
      <Panel className="p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-app-border-strong bg-app-surface-2">
            <Icon className="h-7 w-7" name="settings" />
          </div>
          <div className="min-w-0">
            <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.16em] text-app-muted">WorkFocus</p>
            <h1 className="m-0 text-[clamp(1.75rem,3vw,2.6rem)] font-extrabold tracking-[-0.04em]">
              {settings.setupComplete ? 'Settings' : 'Setup'}
            </h1>
            <p className="mt-1 text-sm text-app-muted">
              {settings.setupComplete ? 'Hours, breaks, blocked sites.' : 'Choose your schedule and blocked sites.'}
            </p>
          </div>
        </div>
      </Panel>

      <Panel className="flex flex-wrap gap-2 p-3">
        <div className="inline-flex items-center gap-2 rounded-2xl border border-app-border bg-app-surface-2 px-3 py-2 text-sm text-app-muted-strong">
          <Icon className="h-4 w-4" name="clock" />
          <span>{BLOCKED_WEEKDAY_LABEL}</span>
        </div>
        <div className="inline-flex items-center gap-2 rounded-2xl border border-app-border bg-app-surface-2 px-3 py-2 text-sm text-app-muted-strong">
          <Icon className="h-4 w-4" name="refresh" />
          <span>Resets daily</span>
        </div>
      </Panel>

      <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-app-border-strong bg-app-surface-2">
              <Icon className="h-7 w-7" name="clock" />
            </div>
            <div>
              <h2 className="m-0 text-[1.08rem] font-extrabold tracking-[-0.04em]">Schedule</h2>
              <p className="mt-1 text-sm text-app-muted">{BLOCKED_WEEKDAY_LABEL}</p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-base font-bold text-app-muted-strong" htmlFor="start-time">
              <span>Start time</span>
              <input
                className={INPUT_CLASS}
                id="start-time"
                name="start-time"
                onChange={(event) => {
                  updateForm({ startTime: event.target.value });
                }}
                required
                type="time"
                value={form.startTime}
              />
            </label>

            <label className="grid gap-2 text-base font-bold text-app-muted-strong" htmlFor="end-time">
              <span>End time</span>
              <input
                className={INPUT_CLASS}
                id="end-time"
                name="end-time"
                onChange={(event) => {
                  updateForm({ endTime: event.target.value });
                }}
                required
                type="time"
                value={form.endTime}
              />
            </label>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-app-border-strong bg-app-surface-2">
              <Icon className="h-7 w-7" name="break" />
            </div>
            <div>
              <h2 className="m-0 text-[1.08rem] font-extrabold tracking-[-0.04em]">Breaks</h2>
              <p className="mt-1 text-sm text-app-muted">Session credits</p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-2 text-base font-bold text-app-muted-strong" htmlFor="free-session-count">
              <span>Sessions per day</span>
              <input
                className={INPUT_CLASS}
                id="free-session-count"
                min="0"
                name="free-session-count"
                onChange={(event) => {
                  updateForm({ freeSessionCountPerDay: event.target.value });
                }}
                required
                step="1"
                type="number"
                value={form.freeSessionCountPerDay}
              />
            </label>

            <label className="grid gap-2 text-base font-bold text-app-muted-strong" htmlFor="free-session-minutes">
              <span>Minutes per session</span>
              <input
                className={INPUT_CLASS}
                id="free-session-minutes"
                min="1"
                name="free-session-minutes"
                onChange={(event) => {
                  updateForm({ freeSessionMinutes: event.target.value });
                }}
                required
                step="1"
                type="number"
                value={form.freeSessionMinutes}
              />
            </label>
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-[18px] border border-app-border-strong bg-app-surface-2">
              <Icon className="h-7 w-7" name="globe" />
            </div>
            <div>
              <h2 className="m-0 text-[1.08rem] font-extrabold tracking-[-0.04em]">Blocked sites</h2>
              <p className="mt-1 text-sm text-app-muted">Add exactly what you want to block</p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <input
              className={INPUT_CLASS}
              id="domain-input"
              onChange={(event) => {
                setDomainInput(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') {
                  return;
                }

                event.preventDefault();
                tryAddDomain();
              }}
              placeholder="x.com"
              spellCheck={false}
              type="text"
              value={domainInput}
            />

            <Button className="md:self-end" onClick={tryAddDomain} type="button" variant="secondary">
              <Icon className="h-4 w-4" name="add" />
              <span>Add</span>
            </Button>
          </div>

          {form.customDomains.length === 0 ? (
            <div className="mt-4 inline-flex rounded-full border border-app-border bg-app-surface-2 px-4 py-2 text-sm text-app-muted">
              No blocked sites yet.
            </div>
          ) : (
            <ul className="mt-4 flex flex-wrap gap-2 p-0" id="domain-list">
              {form.customDomains.map((domain) => (
                <li
                  className="flex list-none items-center gap-2 rounded-full border border-app-border bg-app-surface-2 px-3 py-2"
                  key={domain}
                >
                  <span className="text-sm text-app-muted-strong">{domain}</span>
                  <button
                    aria-label={`Remove ${domain}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-app-border bg-[#0b0b0b] text-app-muted-strong transition hover:border-app-border-strong hover:bg-app-surface"
                    onClick={() => {
                      removeDomain(domain);
                    }}
                    type="button"
                  >
                    <Icon className="h-3.5 w-3.5" name="close" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className={[
              'm-0 inline-flex w-fit items-center rounded-2xl border px-3 py-2 text-sm',
              getStatusClassName(status.tone)
            ].join(' ')}>
              {status.message}
            </p>

            <Button
              className={isSaved ? 'border-[rgba(200,232,206,0.22)] bg-[#191919] text-app-success hover:bg-[#161616]' : ''}
              disabled={isSaving}
              type="submit"
            >
              <Icon className="h-4 w-4" name="save" />
              <span>{isSaving ? 'Saving...' : isSaved ? 'Saved' : 'Save'}</span>
            </Button>
          </div>
        </Panel>
      </form>
    </main>
  );
}
