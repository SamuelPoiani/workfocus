type CreditStepperProps = {
  className?: string;
  max: number;
  minutesPerCredit: number;
  onChange: (value: number) => void;
  value: number;
};

export function CreditStepper({ className = '', max, minutesPerCredit, onChange, value }: CreditStepperProps) {
  const totalMinutes = value * minutesPerCredit;

  return (
    <div className={['grid gap-2', className].join(' ')}>
      <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.08em] text-app-muted">Credits to use</p>
      <div className="inline-flex w-fit items-center gap-3 rounded-2xl border border-app-border bg-app-surface-2 p-2">
        <button
          aria-label="Decrease credits"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-border bg-[#0b0b0b] text-lg text-app-text transition hover:border-app-border-strong hover:bg-app-surface disabled:cursor-default disabled:opacity-50"
          disabled={value <= 1}
          onClick={() => onChange(Math.max(1, value - 1))}
          type="button"
        >
          -
        </button>
        <span className="min-w-[132px] text-center text-sm font-bold text-app-muted-strong">
          {value} {value === 1 ? 'credit' : 'credits'} · {totalMinutes}m
        </span>
        <button
          aria-label="Increase credits"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-app-border bg-[#0b0b0b] text-lg text-app-text transition hover:border-app-border-strong hover:bg-app-surface disabled:cursor-default disabled:opacity-50"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          type="button"
        >
          +
        </button>
      </div>
    </div>
  );
}
