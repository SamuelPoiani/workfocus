import type { HTMLAttributes } from 'react';

type PanelProps = HTMLAttributes<HTMLElement>;

export function Panel({ children, className = '', ...props }: PanelProps) {
  return (
    <section
      {...props}
      className={[
        'rounded-[24px] border border-app-border bg-app-surface shadow-[0_22px_44px_rgba(0,0,0,0.35)]',
        className
      ].join(' ')}
    >
      {children}
    </section>
  );
}
