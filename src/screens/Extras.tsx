// Các màn hình phụ: thần số học, nhắc việc, sao lưu & khôi phục, cài đặt.
import { useRef, useState } from 'react';
import type { BlockType } from '../types';
import { useStore } from '../state/store';
import { weekBlocks } from '../state/selectors';
import { numerology, scheduleTypes } from '../data';
import { lifePathNumber } from '../engine/numerology';
import { exportBackup, importBackup, parseBackup } from '../storage/backup';
import type { BackupFile } from '../storage/types';
import { buildIcs } from '../lib/ics';
import { lastSaveProblem, saveFile } from '../lib/download';
import { IS_ARTIFACT } from '../platform';
import { notifyPermission, notifySupported, requestNotify, showNotification } from '../lib/notify';
import { formatVN, todayISO } from '../lib/date';
import { Avatar, Field, TopBar, confirmDialog, toast } from '../components/ui';
import { CreatePin } from './Lock';

export function NumerologyScreen() {
  const { data } = useStore();
  return (
    <>
      <TopBar title="Góc thần số học" backTo="/them" />
      <div className="note warn mb bold">{numerology.canhBao}</div>
      {data.children.map((child) => {
        const n = lifePathNumber(child.birthDate);
        const info = numerology.so[String(n)];
        return (
          <div className="card" key={child.id}>
            <div className="row">
              <Avatar child={child} />
              <div className="grow">
                <div className="bold">{child.name}</div>
                <div className="muted small">Sinh ngày {formatVN(child.birthDate)}</div>
              </div>
              <div className="center">
                <div className="bignum" style={{ color: child.color }}>{n}</div>
                <div className="muted small">số chủ đạo</div>
              </div>
            </div>
            {info && (
              <>
                <h3 className="mt">{info.ten}</h3>
                <p>{info.moTa}</p>
                <div className="chips mt">{info.tuKhoa.map((k) => <span key={k} className="chip">{k}</span>)}</div>
                <div className="section-title">Chủ đề trò chơi vui</div>
                <p>{info.chuDeTroChoi.join(' · ')}</p>
                <div className="section-title">Lời động viên</div>
                <p>{info.dongVien.map((d) => `“${d}”`).join(' ')}</p>
              </>
            )}
          </div>
        );
      })}
      <p className="muted small">Cách tính: cộng tất cả chữ số của ngày sinh, rút gọn đến khi còn 1 chữ số (giữ nguyên 11, 22, 33). App chỉ dùng số này để chọn lời khen và chủ đề trò chơi – không dùng cho gợi ý sức khỏe, dinh dưỡng, giấc ngủ hay đánh giá phát triển.</p>
    </>
  );
}

const NOTIFY_TYPES: BlockType[] = ['thuc-day', 'an-chinh', 'an-phu', 'hoc', 'van-dong', 'ngu-trua', 'doc-truyen', 'di-ngu', 'tieng-anh'];

export function RemindersScreen() {
  const { data, settings, save } = useStore();
  const [perm, setPerm] = useState(notifyPermission());
  const update = (patch: Partial<typeof settings>) => save('settings', { ...settings, ...patch });

  const enable = async () => {
    const ok = await requestNotify();
    setPerm(notifyPermission());
    if (ok) {
      await update({ notifyEnabled: true });
      void showNotification('Nhà Trí', 'Đã bật nhắc việc theo lịch.', 'nha-tri-test');
    } else toast('Điện thoại chưa cho phép thông báo');
  };
  const toggleType = (t: BlockType) =>
    update({ notifyTypes: settings.notifyTypes.includes(t) ? settings.notifyTypes.filter((x) => x !== t) : [...settings.notifyTypes, t] });

  const exportIcs = async (childId: string) => {
    const child = data.children.find((c) => c.id === childId);
    if (!child) return;
    const ics = buildIcs({
      childName: child.nickname, startDate: todayISO(), week: weekBlocks(data, child, todayISO()),
      leadMinutes: settings.notifyLeadMinutes, types: settings.notifyTypes,
    });
    const result = await saveFile(`lich-${child.id}.ics`, new Blob([ics], { type: 'text/calendar' }));
    if (result === 'khong-luu-duoc') toast(lastSaveProblem);
  };

  return (
    <>
      <TopBar title="Nhắc việc" backTo="/them" />
      <div className="card">
        <h2>Thông báo trên điện thoại</h2>
        {IS_ARTIFACT ? (
          <div className="note info">Bản mở trong Claude không tự gửi thông báo được. Mẹ dùng mục “Thêm vào Lịch điện thoại” bên dưới để điện thoại nhắc đúng giờ.</div>
        ) : !notifySupported() ? (
          <div className="note warn">Trình duyệt này chưa hỗ trợ thông báo. Trên iPhone: mở bằng Safari, bấm Chia sẻ → “Thêm vào Màn hình chính”, rồi mở app từ màn hình chính.</div>
        ) : settings.notifyEnabled && perm === 'granted' ? (
          <>
            <div className="note ok">🔔 Đang bật. App sẽ nhắc trước mỗi việc đã chọn.</div>
            <div className="row mt">
              <button className="btn sm soft" onClick={() => void showNotification('Nhà Trí – thử thông báo', 'Thông báo hoạt động tốt.', 'nha-tri-test')}>Thử thông báo</button>
              <button className="btn sm ghost" onClick={() => void update({ notifyEnabled: false })}>Tắt nhắc việc</button>
            </div>
          </>
        ) : (
          <>
            {perm === 'denied' && <div className="note warn mb">Thông báo đang bị chặn. Mẹ vào Cài đặt của điện thoại → Thông báo → cho phép Nhà Trí.</div>}
            <button className="btn block" onClick={enable}>Bật nhắc việc</button>
          </>
        )}
        {!IS_ARTIFACT && <p className="muted small mt">Lưu ý: thông báo này chỉ hoạt động khi Nhà Trí đang mở hoặc vừa chuyển sang app khác. Muốn nhắc cả khi đã đóng app, dùng mục “Thêm vào Lịch điện thoại” bên dưới.</p>}
      </div>

      <div className="card">
        <h2>Nhắc những việc nào?</h2>
        <div className="chips">
          {NOTIFY_TYPES.map((t) => (
            <button key={t} className={`chipbtn${settings.notifyTypes.includes(t) ? ' on' : ''}`} aria-pressed={settings.notifyTypes.includes(t)} onClick={() => void toggleType(t)}>
              {scheduleTypes[t].icon} {scheduleTypes[t].label}
            </button>
          ))}
        </div>
        <div className="mt">
          <Field label="Nhắc trước">
            <select value={settings.notifyLeadMinutes} onChange={(e) => void update({ notifyLeadMinutes: Number(e.target.value) })}>
              {[0, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m === 0 ? 'Đúng giờ' : `${m} phút`}</option>)}
            </select>
          </Field>
        </div>
      </div>

      <div className="card">
        <h2>Thêm vào Lịch điện thoại</h2>
        <p className="muted small mb">Tải file lịch (.ics) rồi mở bằng app Lịch của điện thoại. Lịch lặp lại hằng tuần theo đúng ngày đi học, ngày ở nhà và ngày có tiếng Anh, kèm chuông báo, kể cả khi Nhà Trí đang đóng. Khi mẹ đổi giờ trong app, cần tải lại file.</p>
        <div className="row wrap">
          {data.children.map((c) => <button key={c.id} className="btn sm soft" onClick={() => void exportIcs(c.id)}>⬇ Lịch của {c.nickname}</button>)}
        </div>
      </div>
    </>
  );
}

export function BackupScreen() {
  const { store, settings, save, reload, volatile, cloud, data } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [error, setError] = useState('');

  const doExport = async () => {
    const backup = await exportBackup(store);
    const result = await saveFile(`nha-tri-sao-luu-${todayISO()}.json`, new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    if (result === 'khong-luu-duoc') toast(lastSaveProblem);
    if (result !== 'da-luu') return;
    await save('settings', { ...settings, lastBackupAt: Date.now() });
    toast('Đã tạo file sao lưu');
  };
  const onFile = async (file: File | undefined) => {
    setError('');
    setPending(null);
    if (!file) return;
    try {
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setError((e as Error).message);
    }
    if (input.current) input.current.value = '';
  };
  const doImport = async (mode: 'thay-the' | 'gop') => {
    if (!pending) return;
    if (mode === 'thay-the' && !(await confirmDialog('Thay toàn bộ dữ liệu hiện có bằng dữ liệu trong file?', 'Thay thế'))) return;
    await importBackup(store, pending, mode);
    setPending(null);
    await reload();
    toast('Đã khôi phục dữ liệu');
  };
  const count = (b: BackupFile) => Object.values(b.data).reduce((s, l) => s + (l?.length ?? 0), 0);

  return (
    <>
      <TopBar title="Sao lưu & khôi phục" backTo="/them" />
      {volatile && <div className="note danger mb">Trình duyệt đang chặn lưu dữ liệu – hãy sao lưu ngay trước khi đóng app.</div>}
      <div className="card">
        <h2>Sao lưu ra file</h2>
        <p className="muted">{cloud
          ? 'Dữ liệu của Nhà Trí lưu theo tài khoản Claude của mẹ, mở trên máy nào cũng thấy. Thỉnh thoảng mẹ vẫn nên tạo một file sao lưu để giữ riêng.'
          : 'Dữ liệu của Nhà Trí chỉ nằm trên điện thoại này. Mẹ nên sao lưu mỗi tuần và cất file vào Zalo, Google Drive hoặc iCloud.'}</p>
        <p className="mt">Lần sao lưu gần nhất: <b>{settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleString('vi-VN') : 'chưa có'}</b></p>
        <p className="muted small">Đang lưu {data.days.length} ngày nhật ký, {data.measurements.length} lần đo, {data.lessons.length} buổi học.</p>
        <button className="btn block mt" onClick={doExport}>⬇ Tạo file sao lưu (JSON)</button>
      </div>
      <div className="card">
        <h2>Khôi phục từ file</h2>
        <input ref={input} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => void onFile(e.target.files?.[0])} />
        <button className="btn block soft" onClick={() => input.current?.click()}>Chọn file sao lưu…</button>
        {error && <div className="note danger mt">{error}</div>}
        {pending && (
          <div className="note info mt">
            File sao lưu ngày <b>{new Date(pending.exportedAt).toLocaleString('vi-VN')}</b>, gồm {count(pending)} bản ghi.
            <div className="stack mt">
              <button className="btn" onClick={() => void doImport('gop')}>Gộp với dữ liệu đang có</button>
              <button className="btn danger" onClick={() => void doImport('thay-the')}>Thay thế toàn bộ</button>
              <button className="btn ghost" onClick={() => setPending(null)}>Hủy</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function SettingsScreen() {
  const [changing, setChanging] = useState(false);
  if (changing) {
    return (
      <CreatePin
        title="Đổi mã PIN"
        onDone={() => {
          setChanging(false);
          toast('Đã đổi mã PIN');
        }}
      />
    );
  }
  return (
    <>
      <TopBar title="Mã PIN & giới thiệu" backTo="/them" />
      <div className="card">
        <h2>Mã PIN</h2>
        <p className="muted">Mã PIN chỉ để người khác không mở nhầm app, không phải mã hóa dữ liệu. App tự khóa lại sau 5 phút không dùng.</p>
        <button className="btn block mt" onClick={() => setChanging(true)}>Đổi mã PIN</button>
      </div>
      <div className="card">
        <h2>Về Nhà Trí</h2>
        <p>App giúp mẹ theo dõi, chăm sóc và dạy hai bé Quốc Trí và Minh Trí mỗi ngày.</p>
        <ul className="steps">
          <li>{IS_ARTIFACT ? 'Dữ liệu lưu riêng theo tài khoản Claude của mẹ; người khác mở trang này không thấy.' : 'Dữ liệu chỉ lưu trên máy này, không gửi đi đâu.'}</li>
          <li>Chuẩn tăng trưởng: WHO 2006 (0–5 tuổi) và WHO 2007 (5–19 tuổi), bảng số liệu nhúng sẵn trong app.</li>
          <li>Thông tin sức khỏe chỉ để tham khảo, không thay thế bác sĩ. App không đưa liều thuốc.</li>
          <li>App không có mục tiêm chủng.</li>
        </ul>
        <p className="muted small mt">Phiên bản 1.1.0</p>
      </div>
    </>
  );
}
