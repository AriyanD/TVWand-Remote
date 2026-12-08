import type { ReactNode } from 'react';

import { useHoldRepeat } from '../hooks/useHoldRepeat';
import { cx } from '../lib/cx';
import { Icon } from './Icon';

export type ButtonVariant = 'default' | 'secondary' | 'danger' | 'accent' | 'filled';

const BASE =
  'inline-flex items-center justify-center transition-transform duration-key-press ease-key-press active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

const BORDER = 'border border-light-outline-variant dark:border-dark-outline-variant';
const RAISED =
  'bg-light-surface-container-high dark:bg-dark-surface-container-high hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest';

export const VARIANTS: Record<ButtonVariant, string> = {
  default: cx(RAISED, BORDER, 'text-light-on-surface dark:text-dark-on-surface'),
  danger: cx(RAISED, BORDER, 'text-light-error dark:text-dark-error'),
  accent: cx(RAISED, BORDER, 'text-light-primary dark:text-dark-primary'),
  secondary: cx(
    'bg-light-secondary-container dark:bg-dark-secondary-container hover:opacity-90',
    BORDER,
    'text-light-on-secondary-container dark:text-dark-on-secondary-container',
  ),
  filled: 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90',
};

interface IconButtonProps {
  icon?: string;
  /** Accessible name (also used as tooltip) */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  iconSize?: number;
  /** Hold to repeat (volume, arrows…) */
  repeat?: boolean;
  className?: string;
  children?: ReactNode;
}

export function IconButton({
  icon,
  label,
  onPress,
  variant = 'default',
  iconSize = 20,
  repeat = false,
  className,
  children,
}: IconButtonProps) {
  const handlers = useHoldRepeat(onPress, repeat);

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(BASE, VARIANTS[variant], 'rounded-md', className)}
      {...handlers}
    >
      {icon && <Icon name={icon} size={iconSize} />}
      {children}
    </button>
  );
}
