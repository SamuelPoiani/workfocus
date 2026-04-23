import type { FreeSessionOverlayStateResponse, StartFreeSessionResponse } from '../lib/types';

declare global {
  interface Window {
    __workfocusBreakPromptMounted?: boolean;
  }
}

const HOST_ID = 'workfocus-break-prompt-root';
const REFRESH_INTERVAL_MS = 30_000;
const TICK_INTERVAL_MS = 1_000;
const PROMPT_WINDOW_MS = 60_000;

const SHADOW_STYLES = `
  :host {
    all: initial;
  }

  .shell {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 2147483647;
    pointer-events: none;
  }

  .card {
    width: min(360px, calc(100vw - 32px));
    padding: 16px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 18px;
    background: rgba(15, 15, 15, 0.96);
    color: #f5f5f5;
    box-shadow: 0 18px 38px rgba(0, 0, 0, 0.32);
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    pointer-events: auto;
  }

  .eyebrow {
    margin: 0 0 8px;
    color: #f1c97b;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .title {
    margin: 0;
    font-size: 18px;
    font-weight: 800;
    line-height: 1.2;
  }

  .copy,
  .meta,
  .feedback {
    margin: 8px 0 0;
    font-size: 14px;
    line-height: 1.45;
  }

  .copy,
  .meta {
    color: rgba(255, 255, 255, 0.76);
  }

  .feedback {
    color: #ffb4b4;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 14px;
    flex-wrap: wrap;
  }

  .stepper {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 6px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.04);
  }

  .stepper-button {
    appearance: none;
    width: 30px;
    height: 30px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 10px;
    background: #080808;
    color: #f5f5f5;
    font-size: 15px;
    font-weight: 800;
    cursor: pointer;
  }

  .stepper-button:disabled,
  .button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .stepper-value {
    min-width: 104px;
    color: rgba(255, 255, 255, 0.82);
    font-size: 13px;
    font-weight: 700;
    text-align: center;
  }

  .button {
    appearance: none;
    border: 0;
    border-radius: 12px;
    background: #f5f5f5;
    color: #111;
    padding: 11px 14px;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }

  @media (max-width: 640px) {
    .shell {
      left: 16px;
      right: 16px;
      bottom: 16px;
    }

    .card {
      width: auto;
    }

    .actions {
      align-items: stretch;
      flex-direction: column;
    }

    .button {
      width: 100%;
    }
  }
`;

type PromptElements = {
  button: HTMLButtonElement;
  copy: HTMLParagraphElement;
  decreaseButton: HTMLButtonElement;
  feedback: HTMLParagraphElement;
  increaseButton: HTMLButtonElement;
  meta: HTMLParagraphElement;
  shell: HTMLDivElement;
  stepperValue: HTMLSpanElement;
  title: HTMLParagraphElement;
};

type PromptState = {
  activeUntilMs: number | null;
  busy: boolean;
  error: string;
  freeSessionMinutes: number;
  remainingSessions: number;
  selectedCredits: number;
  shouldPrompt: boolean;
};

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  options: {
    ariaLabel?: string;
    className?: string;
    hidden?: boolean;
    textContent?: string;
    type?: 'button' | 'reset' | 'submit';
  } = {}
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);

  if (options.className) {
    element.className = options.className;
  }

  if (options.textContent !== undefined) {
    element.textContent = options.textContent;
  }

  if (options.hidden !== undefined) {
    element.hidden = options.hidden;
  }

  if (options.ariaLabel) {
    element.setAttribute('aria-label', options.ariaLabel);
  }

  if (options.type && element instanceof HTMLButtonElement) {
    element.type = options.type;
  }

  return element;
}

function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getSessionMessage(response: StartFreeSessionResponse | undefined): string {
  switch (response?.reason) {
    case 'disabled':
      return 'Break credits are disabled in your settings.';
    case 'no_sessions':
      return 'Not enough break credits are left for today.';
    case 'outside_schedule':
      return 'Break credits can only be used during a focus block.';
    case 'not_ready':
      return 'Finish setup before starting another break.';
    default:
      return 'Unable to continue your break right now.';
  }
}

function createPromptElements(shadowRoot: ShadowRoot): PromptElements {
  const style = createElement('style');
  style.textContent = SHADOW_STYLES;

  const shell = createElement('div', { className: 'shell', hidden: true });
  const card = createElement('section', { className: 'card' });
  card.setAttribute('aria-live', 'polite');

  const eyebrow = createElement('p', { className: 'eyebrow', textContent: 'WorkFocus' });
  const title = createElement('p', { className: 'title' });
  const copy = createElement('p', { className: 'copy' });
  const actions = createElement('div', { className: 'actions' });
  const stepper = createElement('div', { className: 'stepper' });
  const decreaseButton = createElement('button', {
    ariaLabel: 'Decrease credits',
    className: 'stepper-button',
    textContent: '-',
    type: 'button'
  });
  const stepperValue = createElement('span', { className: 'stepper-value' });
  const increaseButton = createElement('button', {
    ariaLabel: 'Increase credits',
    className: 'stepper-button',
    textContent: '+',
    type: 'button'
  });
  const button = createElement('button', { className: 'button', type: 'button' });
  const meta = createElement('p', { className: 'meta' });
  const feedback = createElement('p', { className: 'feedback', hidden: true });

  stepper.append(decreaseButton, stepperValue, increaseButton);
  actions.append(stepper, button);
  card.append(eyebrow, title, copy, actions, meta, feedback);
  shell.append(card);
  shadowRoot.append(style, shell);

  return {
    button,
    copy,
    decreaseButton,
    feedback,
    increaseButton,
    meta,
    shell,
    stepperValue,
    title
  };
}

function renderPrompt(elements: PromptElements, state: PromptState): void {
  const timeLeftMs = state.activeUntilMs === null ? 0 : state.activeUntilMs - Date.now();
  const shouldShow = state.shouldPrompt && timeLeftMs > 0 && timeLeftMs <= PROMPT_WINDOW_MS;

  elements.shell.hidden = !shouldShow;

  if (!shouldShow) {
    elements.feedback.hidden = true;
    return;
  }

  elements.title.textContent = `Break ends in ${formatCountdown(timeLeftMs)}`;
  elements.copy.textContent = 'Use more break credits to keep using this site.';
  elements.meta.textContent = `${state.remainingSessions} ${state.remainingSessions === 1 ? 'credit' : 'credits'} left today.`;
  elements.stepperValue.textContent = `${state.selectedCredits} ${state.selectedCredits === 1 ? 'credit' : 'credits'}`;
  elements.decreaseButton.disabled = state.busy || state.selectedCredits <= 1;
  elements.increaseButton.disabled = state.busy || state.selectedCredits >= state.remainingSessions;
  elements.button.disabled = state.busy;
  elements.button.textContent = `Use ${state.selectedCredits * state.freeSessionMinutes}m break`;
  elements.feedback.hidden = state.error === '';
  elements.feedback.textContent = state.error;
}

async function refreshState(elements: PromptElements, state: PromptState): Promise<void> {
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'get-free-session-overlay-state',
      url: window.location.href
    }) as FreeSessionOverlayStateResponse;

    state.activeUntilMs = response.activeUntil ? new Date(response.activeUntil).getTime() : null;
    state.freeSessionMinutes = response.freeSessionMinutes;
    state.remainingSessions = response.remainingSessions;
    state.shouldPrompt = response.shouldPrompt;
    state.selectedCredits = Math.max(1, Math.min(state.selectedCredits, Math.max(state.remainingSessions, 1)));
    state.error = '';
  } catch {
    state.activeUntilMs = null;
    state.shouldPrompt = false;
  }

  renderPrompt(elements, state);
}

async function continueSession(elements: PromptElements, state: PromptState): Promise<void> {
  if (state.busy) {
    return;
  }

  state.busy = true;
  state.error = '';
  renderPrompt(elements, state);

  try {
    const response = await chrome.runtime.sendMessage({
      creditsToUse: state.selectedCredits,
      type: 'continue-free-session'
    }) as StartFreeSessionResponse | undefined;

    if (!response?.ok) {
      state.error = getSessionMessage(response);
    }
  } catch {
    state.error = 'Unable to continue your break right now.';
  }

  state.busy = false;
  await refreshState(elements, state);
}

function mountPrompt(): void {
  if (!document.documentElement) {
    return;
  }

  const host = createElement('div');
  host.id = HOST_ID;

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const elements = createPromptElements(shadowRoot);
  const state: PromptState = {
    activeUntilMs: null,
    busy: false,
    error: '',
    freeSessionMinutes: 0,
    remainingSessions: 0,
    selectedCredits: 1,
    shouldPrompt: false
  };

  document.documentElement.append(host);

  elements.button.addEventListener('click', () => {
    void continueSession(elements, state);
  });

  elements.decreaseButton.addEventListener('click', () => {
    state.selectedCredits = Math.max(1, state.selectedCredits - 1);
    renderPrompt(elements, state);
  });

  elements.increaseButton.addEventListener('click', () => {
    state.selectedCredits = Math.min(state.remainingSessions, state.selectedCredits + 1);
    renderPrompt(elements, state);
  });

  chrome.storage.onChanged.addListener((_, areaName) => {
    if (areaName === 'local' || areaName === 'sync') {
      void refreshState(elements, state);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void refreshState(elements, state);
    }
  });

  window.setInterval(() => {
    renderPrompt(elements, state);
  }, TICK_INTERVAL_MS);

  window.setInterval(() => {
    void refreshState(elements, state);
  }, REFRESH_INTERVAL_MS);

  void refreshState(elements, state);
}

if (!window.__workfocusBreakPromptMounted) {
  window.__workfocusBreakPromptMounted = true;

  if (document.documentElement) {
    mountPrompt();
  } else {
    window.addEventListener(
      'DOMContentLoaded',
      () => {
        mountPrompt();
      },
      { once: true }
    );
  }
}
