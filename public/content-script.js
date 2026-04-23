(() => {
  const HOST_ID = 'workfocus-break-prompt-root';
  const REFRESH_INTERVAL_MS = 30_000;
  const TICK_INTERVAL_MS = 1_000;
  const PROMPT_WINDOW_MS = 60_000;

  if (window.__workfocusBreakPromptMounted) {
    return;
  }

  window.__workfocusBreakPromptMounted = true;

  const state = {
    activeUntilMs: null,
    busy: false,
    error: '',
    freeSessionMinutes: 0,
    remainingSessions: 0,
    selectedCredits: 1,
    shouldPrompt: false
  };

  const host = document.createElement('div');
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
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
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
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

      .stepper-button:disabled {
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

      .button:disabled {
        cursor: default;
        opacity: 0.55;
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
    </style>
    <div class="shell" hidden>
      <section class="card" aria-live="polite">
        <p class="eyebrow">WorkFocus</p>
        <p class="title"></p>
        <p class="copy"></p>
        <div class="actions">
          <div class="stepper">
            <button class="stepper-button" type="button" data-action="decrease" aria-label="Decrease credits">-</button>
            <span class="stepper-value"></span>
            <button class="stepper-button" type="button" data-action="increase" aria-label="Increase credits">+</button>
          </div>
          <button class="button" type="button"></button>
        </div>
        <p class="meta"></p>
        <p class="feedback" hidden></p>
      </section>
    </div>
  `;

  const shell = shadow.querySelector('.shell');
  const title = shadow.querySelector('.title');
  const copy = shadow.querySelector('.copy');
  const meta = shadow.querySelector('.meta');
  const button = shadow.querySelector('.button');
  const feedback = shadow.querySelector('.feedback');
  const decreaseButton = shadow.querySelector('[data-action="decrease"]');
  const increaseButton = shadow.querySelector('[data-action="increase"]');
  const stepperValue = shadow.querySelector('.stepper-value');

  function ensureMounted() {
    if (!document.documentElement) {
      return false;
    }

    if (!document.getElementById(HOST_ID)) {
      document.documentElement.append(host);
    }

    return true;
  }

  function formatCountdown(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function getSessionMessage(response) {
    switch (response && response.reason) {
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

  function render() {
    if (!shell || !title || !copy || !meta || !button || !feedback) {
      return;
    }

    const timeLeftMs = state.activeUntilMs === null ? 0 : state.activeUntilMs - Date.now();
    const shouldShow = state.shouldPrompt && timeLeftMs > 0 && timeLeftMs <= PROMPT_WINDOW_MS;

    shell.hidden = !shouldShow;

    if (!shouldShow) {
      feedback.hidden = true;
      return;
    }

    title.textContent = `Break ends in ${formatCountdown(timeLeftMs)}`;
    copy.textContent = `Use more break credits to keep using this site.`;
    meta.textContent = `${state.remainingSessions} ${state.remainingSessions === 1 ? 'credit' : 'credits'} left today.`;
    if (stepperValue) {
      stepperValue.textContent = `${state.selectedCredits} ${state.selectedCredits === 1 ? 'credit' : 'credits'}`;
    }
    if (decreaseButton) {
      decreaseButton.disabled = state.busy || state.selectedCredits <= 1;
    }
    if (increaseButton) {
      increaseButton.disabled = state.busy || state.selectedCredits >= state.remainingSessions;
    }
    button.textContent = `Use ${state.selectedCredits * state.freeSessionMinutes}m break`;
    button.disabled = state.busy;
    feedback.hidden = state.error === '';
    feedback.textContent = state.error;
  }

  async function refreshState() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'get-free-session-overlay-state',
        url: window.location.href
      });

      state.activeUntilMs = response && response.activeUntil ? new Date(response.activeUntil).getTime() : null;
      state.freeSessionMinutes = response && typeof response.freeSessionMinutes === 'number' ? response.freeSessionMinutes : 0;
      state.remainingSessions = response && typeof response.remainingSessions === 'number' ? response.remainingSessions : 0;
      state.shouldPrompt = Boolean(response && response.shouldPrompt);
      state.selectedCredits = Math.max(1, Math.min(state.selectedCredits, Math.max(state.remainingSessions, 1)));
      state.error = '';
    } catch (_) {
      state.activeUntilMs = null;
      state.shouldPrompt = false;
    }

    render();
  }

  button && button.addEventListener('click', async () => {
    if (state.busy) {
      return;
    }

    state.busy = true;
    state.error = '';
    render();

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'continue-free-session',
        creditsToUse: state.selectedCredits
      });

      if (!response || !response.ok) {
        state.error = getSessionMessage(response);
      }
    } catch (_) {
      state.error = 'Unable to continue your break right now.';
    }

    state.busy = false;
    await refreshState();
  });

  decreaseButton && decreaseButton.addEventListener('click', () => {
    state.selectedCredits = Math.max(1, state.selectedCredits - 1);
    render();
  });

  increaseButton && increaseButton.addEventListener('click', () => {
    state.selectedCredits = Math.min(state.remainingSessions, state.selectedCredits + 1);
    render();
  });

  if (ensureMounted()) {
    void refreshState();
  } else {
    window.addEventListener(
      'DOMContentLoaded',
      () => {
        if (ensureMounted()) {
          void refreshState();
        }
      },
      { once: true }
    );
  }

  chrome.storage.onChanged.addListener((_, areaName) => {
    if (areaName === 'local' || areaName === 'sync') {
      void refreshState();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void refreshState();
    }
  });

  window.setInterval(render, TICK_INTERVAL_MS);
  window.setInterval(() => {
    void refreshState();
  }, REFRESH_INTERVAL_MS);
})();
