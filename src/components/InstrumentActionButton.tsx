import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import './InstrumentActionButton.css';

interface InstrumentActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: ReactNode;
  detail?: ReactNode;
  icon: ReactNode;
  accent?: string;
  emphasis?: boolean;
  active?: boolean;
  density?: 'normal' | 'compact';
  indicator?: ReactNode;
}

export default function InstrumentActionButton({ label, detail, icon, accent = '#7dd3fc', emphasis = false,
  active, density = 'normal', indicator, className = '', style, ...props }: InstrumentActionButtonProps) {
  return <button type="button" {...props} aria-pressed={active ?? props['aria-pressed']}
    className={`instrument-action ${emphasis ? 'instrument-action-primary' : ''} ${className}`}
    data-density={density} style={{ ...style, '--instrument-accent': accent } as CSSProperties}>
    <span className="instrument-action-icon" aria-hidden="true">{icon}</span>
    <span className="instrument-action-copy"><strong>{label}</strong>{detail ? <small>{detail}</small> : null}</span>
    {indicator}
  </button>;
}
