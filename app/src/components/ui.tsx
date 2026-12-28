import { useEffect, useRef, type ReactNode } from 'react';
import { useBack } from '../lib/back';
import { BackIcon, CloseIcon } from './icons';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useBack(true, onClose);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button ref={close} className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </header>
        {children}
      </div>
    </div>
  );
}

/** A full-screen sub-page with its own scroll. */
export function Page({ label, onBack, children, scrollRef, onScroll }: {
  label: string; onBack: () => void; children: ReactNode;
  scrollRef?: React.Ref<HTMLDivElement>; onScroll?: () => void;
}) {
  return (
    <div className="page">
      <header className="page-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back"><BackIcon size={22} /></button>
        <span>{label}</span>
      </header>
      <div className="page-body" ref={scrollRef} onScroll={onScroll}>{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="switch" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <i aria-hidden="true" />
    </button>
  );
}
