import type { ComponentProps, ReactNode } from 'react';

export type SegmentOption<Value extends string> = {
  value: Value;
  label: ReactNode;
  badge?: ReactNode;
};

type SegmentedControlProps<Value extends string> = {
  label: string;
  value: Value;
  options: SegmentOption<Value>[];
  onChange: (value: Value) => void;
  size?: 'sm' | 'md';
};

export function SegmentedControl<Value extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
}: SegmentedControlProps<Value>) {
  const height = size === 'sm' ? 'h-7 text-xs' : 'h-8 text-[13px]';

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border bg-muted p-0.5"
    >
      {options.map((option) => {
        const selected = option.value === value;
        const selectedStyle = selected
          ? 'bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)] ring-1 ring-border'
          : 'text-muted-foreground hover:text-foreground';

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`inline-flex ${height} items-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring ${selectedStyle}`}
          >
            {option.label}
            {option.badge}
          </button>
        );
      })}
    </div>
  );
}

type Tone = 'neutral' | 'danger' | 'info';

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const toneStyle: Record<Tone, string> = {
    neutral: 'bg-muted text-muted-foreground border-border',
    danger: 'bg-danger-soft text-danger border-danger-line/30',
    info: 'bg-info-soft text-info border-info/25',
  };

  return (
    <span
      className={`inline-flex h-5 items-center rounded-full border px-1.5 font-mono text-[11px] leading-none tabular-nums ${toneStyle[tone]}`}
    >
      {children}
    </span>
  );
}

type PanelProps = {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Panel({ title, actions, children, className = '' }: PanelProps) {
  return (
    <section
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgb(0_0_0/0.03)] ${className}`}
    >
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2 text-[13px] font-medium">{title}</div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
      <div className="relative min-h-0 flex-1">{children}</div>
    </section>
  );
}

export function IconButton({ className = '', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: 'primary' | 'secondary' }) {
  const variantStyle =
    variant === 'primary'
      ? 'bg-foreground text-background hover:bg-foreground/90 border-transparent'
      : 'bg-card text-foreground hover:bg-accent';

  return (
    <button
      type="button"
      className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 ${variantStyle} ${className}`}
      {...props}
    />
  );
}
