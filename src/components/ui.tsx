// Các thành phần giao diện dùng chung.
import { useEffect, useState, type ReactNode } from 'react';
import type { Child } from '../types';
import { back } from '../lib/router';
import { HEALTH_DISCLAIMER } from '../data';

export function TopBar({ title, sub, backTo, right }: { title: string; sub?: string; backTo?: string; right?: ReactNode }) {
  return (
    <header className="topbar">
      {backTo && (
        <button className="back" aria-label="Quay lại" onClick={() => back(backTo)}>
          ‹
        </button>
      )}
      <h1>
        {title}
        {sub && <span className="sub">{sub}</span>}
      </h1>
      {right}
    </header>
  );
}

export function Seg<T extends string>({ value, options, onChange, small }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  small?: boolean;
}) {
  return (
    <div className={`seg${small ? ' small' : ''}`} role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChildTabs({ items, value, onChange }: { items: Child[]; value: string; onChange: (id: string) => void }) {
  return <Seg value={value} onChange={onChange} options={items.map((c) => ({ value: c.id, label: c.nickname }))} />;
}

export function Avatar({ child }: { child: Child }) {
  const initial = child.nickname.split(' ').pop()?.charAt(0) ?? '?';
  return (
    <div className="avatar" style={{ background: child.color }} aria-hidden>
      {initial}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button aria-label="Đóng" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Disclaimer({ text = HEALTH_DISCLAIMER }: { text?: string }) {
  return (
    <p className="disclaimer">
      <span aria-hidden>ⓘ</span>
      <span>{text}</span>
    </p>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Toggle2<T extends string>({ value, a, b, onChange }: {
  value: T | undefined;
  a: { value: T; label: string };
  b: { value: T; label: string };
  onChange: (v: T) => void;
}) {
  return (
    <div className="toggle2">
      <button className={value === a.value ? 'on' : ''} onClick={() => onChange(a.value)}>{a.label}</button>
      <button className={value === b.value ? 'on alt' : ''} onClick={() => onChange(b.value)}>{b.label}</button>
    </div>
  );
}

let toastSetter: ((msg: string) => void) | null = null;
export function toast(msg: string): void {
  toastSetter?.(msg);
}
export function ToastHost() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    toastSetter = setMsg;
    return () => {
      toastSetter = null;
    };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

interface ConfirmState {
  message: string;
  okLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}
let confirmSetter: ((s: ConfirmState | null) => void) | null = null;

/**
 * Hỏi lại trước khi làm việc khó hoàn tác. Dùng hộp thoại của app thay cho `confirm()` của trình duyệt
 * (bị chặn khi app chạy nhúng trong trang khác).
 */
export function confirmDialog(message: string, okLabel = 'Xóa', danger = true): Promise<boolean> {
  return new Promise((resolve) => {
    if (!confirmSetter) {
      resolve(false);
      return;
    }
    confirmSetter({ message, okLabel, danger, resolve });
  });
}

export function ConfirmHost() {
  const [state, setState] = useState<ConfirmState | null>(null);
  useEffect(() => {
    confirmSetter = setState;
    return () => {
      confirmSetter = null;
    };
  }, []);
  if (!state) return null;
  const answer = (ok: boolean) => {
    state.resolve(ok);
    setState(null);
  };
  return (
    <div className="confirm-back" onClick={() => answer(false)}>
      <div className="confirm" role="alertdialog" aria-modal="true" aria-label={state.message} onClick={(e) => e.stopPropagation()}>
        <p>{state.message}</p>
        <div className="row mt">
          <button className="btn ghost grow" onClick={() => answer(false)}>Không</button>
          <button className={`btn grow${state.danger ? ' danger' : ''}`} onClick={() => answer(true)}>{state.okLabel}</button>
        </div>
      </div>
    </div>
  );
}

/** Đổi chuỗi người dùng gõ ("17,5" hoặc "17.5") thành số. */
export function parseNumber(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

export function formatNumber(n: number, digits = 1): string {
  return (Math.round(n * 10 ** digits) / 10 ** digits).toString().replace('.', ',');
}
