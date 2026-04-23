import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: ButtonVariant;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-app-text text-[#090909] hover:bg-white',
  secondary:
    'border-app-border bg-app-surface-2 text-app-text hover:border-app-border-strong hover:bg-[#1a1a1a]'
};

export function Button({ children, className = '', type = 'button', variant = 'primary', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-2xl border border-transparent px-4 py-3 text-[15px] font-bold tracking-[-0.02em] transition duration-150 hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-default disabled:opacity-50',
        VARIANT_CLASSES[variant],
        className
      ].join(' ')}
    >
      {children}
    </button>
  );
}
