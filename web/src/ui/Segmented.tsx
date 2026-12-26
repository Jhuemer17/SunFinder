import type { CSSProperties, ReactNode } from 'react';

interface Option<T> {
  value: T;
  content: ReactNode;
  label?: string;
}

interface Props<T> {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  icons?: boolean;
}

export function Segmented<T extends string | number>({ label, options, value, onChange, icons }: Props<T>) {
  const index = options.findIndex(o => o.value === value);
  return (
    <div className={icons ? 'seg icons' : 'seg'} role="group" aria-label={label} style={{ '--n': options.length, '--i': index } as CSSProperties}>
      {options.map(o => (
        <button key={o.value} type="button" aria-pressed={o.value === value} aria-label={o.label} onClick={() => o.value !== value && onChange(o.value)}>
          {o.content}
        </button>
      ))}
    </div>
  );
}
