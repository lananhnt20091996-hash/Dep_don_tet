// Màn hình khóa bằng mã PIN 4 số (tạo mã ở lần mở đầu tiên).
import { useState } from 'react';
import { useStore } from '../state/store';
import { hashPin, makeSalt } from '../lib/pin';
import { parseVN } from '../lib/date';
import logo from '../assets/logo.svg';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PinPad({ title, hint, error, onDone, footer }: {
  title: string; hint?: string; error?: string; onDone: (pin: string) => void; footer?: React.ReactNode;
}) {
  const [pin, setPin] = useState('');
  const press = (k: string) => {
    if (pin.length >= 4) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        setPin('');
        onDone(next);
      }, 120);
    }
  };
  return (
    <div className="lock">
      <img src={logo} alt="" width={72} height={72} />
      <h1>{title}</h1>
      {hint && <p className="muted">{hint}</p>}
      <div className="dots" aria-label={`Đã nhập ${pin.length} trên 4 số`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
      </div>
      <p className="small" style={{ color: 'var(--danger)', minHeight: '1.4em' }} role="alert">{error}</p>
      <div className="keypad">
        {KEYS.map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}
        <span />
        <button onClick={() => press('0')}>0</button>
        <button className="plain" aria-label="Xóa" onClick={() => setPin(pin.slice(0, -1))}>⌫</button>
      </div>
      {footer}
    </div>
  );
}

export function CreatePin({ onDone, title = 'Tạo mã PIN' }: { onDone: () => void; title?: string }) {
  const { settings, save } = useStore();
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState('');
  return (
    <PinPad
      title={first ? 'Nhập lại mã PIN' : title}
      hint={first ? 'Nhập lại 4 số vừa chọn để xác nhận.' : 'Chọn 4 số để mở app Nhà Trí.'}
      error={error}
      onDone={async (pin) => {
        if (!first) {
          setFirst(pin);
          setError('');
          return;
        }
        if (pin !== first) {
          setFirst(null);
          setError('Hai lần nhập không giống nhau. Mời chọn lại.');
          return;
        }
        const pinSalt = makeSalt();
        await save('settings', { ...settings, pinSalt, pinHash: await hashPin(pin, pinSalt) });
        onDone();
      }}
    />
  );
}

export function Lock({ onUnlock }: { onUnlock: () => void }) {
  const { settings, data } = useStore();
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [answer, setAnswer] = useState('');

  if (!settings.pinHash || resetting) return <CreatePin onDone={onUnlock} title={resetting ? 'Tạo mã PIN mới' : 'Tạo mã PIN'} />;

  if (forgot) {
    const eldest = data.children[0];
    return (
      <div className="lock">
        <h1>Quên mã PIN</h1>
        <p className="muted">Nhập ngày sinh của {eldest?.name ?? 'bé lớn'} (ngày/tháng/năm) để đặt lại mã.</p>
        <label className="field" style={{ width: '100%' }}>
          <input inputMode="numeric" placeholder="vd: 01/03/2021" value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </label>
        <p className="small" style={{ color: 'var(--danger)', minHeight: '1.4em' }}>{error}</p>
        <button
          className="btn block"
          onClick={() => {
            if (eldest && parseVN(answer) === eldest.birthDate) {
              setError('');
              setResetting(true);
            } else setError('Ngày sinh chưa đúng.');
          }}
        >
          Đặt lại mã PIN
        </button>
        <button className="linkbtn" onClick={() => { setForgot(false); setError(''); }}>Quay lại nhập mã</button>
      </div>
    );
  }

  return (
    <PinPad
      title="Nhà Trí"
      hint="Nhập mã PIN để mở"
      error={error}
      onDone={async (pin) => {
        if ((await hashPin(pin, settings.pinSalt ?? '')) === settings.pinHash) onUnlock();
        else setError('Mã PIN chưa đúng.');
      }}
      footer={<button className="linkbtn" onClick={() => { setForgot(true); setError(''); }}>Quên mã PIN?</button>}
    />
  );
}
