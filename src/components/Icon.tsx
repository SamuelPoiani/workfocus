import type { LucideIcon } from 'lucide-react';
import {
  Ban,
  Check,
  Clock3,
  Coffee,
  Crosshair,
  Globe,
  Plus,
  RotateCw,
  Settings,
  X
} from 'lucide-react';

export type IconName =
  | 'add'
  | 'block'
  | 'break'
  | 'close'
  | 'clock'
  | 'focus'
  | 'globe'
  | 'refresh'
  | 'save'
  | 'settings';

const ICONS: Record<IconName, LucideIcon> = {
  add: Plus,
  block: Ban,
  break: Coffee,
  close: X,
  clock: Clock3,
  focus: Crosshair,
  globe: Globe,
  refresh: RotateCw,
  save: Check,
  settings: Settings
};

type IconProps = {
  name: IconName;
  className?: string;
};

export function Icon({ name, className = 'h-5 w-5' }: IconProps) {
  const LucideIcon = ICONS[name];

  return (
    <span aria-hidden="true" className="inline-flex shrink-0 leading-none">
      <LucideIcon absoluteStrokeWidth className={className} strokeWidth={1.8} />
    </span>
  );
}
