// Học tập: lộ trình tiền tiểu học của anh, tiếng Anh ở trung tâm, học qua chơi của em.
import { useState } from 'react';
import type { Child, EnglishClass, EnglishHomework } from '../types';
import { newId, useStore } from '../state/store';
import { curriculumWeeks, playActivities, sessions } from '../data';
import { curriculumProgress, nextSession, reviewStatus } from '../engine/review';
import { hashSeed } from '../engine/suggestions';
import { formatShort, formatVN, todayISO, WEEKDAY_NAMES } from '../lib/date';
import { Field, Seg, Sheet, TopBar, confirmDialog, toast } from '../components/ui';
import { go } from '../lib/router';

type Tab = 'lo-trinh' | 'tieng-anh' | 'tri-em';

export function LearnScreen({ tab }: { tab?: string }) {
  const { data } = useStore();
  const big = data.children.find((c) => c.concernTags.includes('vao-lop-1')) ?? data.children[0];
  const little = data.children.find((c) => c.id !== big?.id) ?? data.children[data.children.length - 1];
  const current: Tab = tab === 'tieng-anh' || tab === 'tri-em' ? tab : 'lo-trinh';
  if (!big || !little) return null;
  return (
    <>
      <TopBar title="Học tập" />
      <Seg
        value={current}
        onChange={(v) => go(v === 'lo-trinh' ? '/hoc' : `/hoc/${v}`)}
        options={[
          { value: 'lo-trinh', label: `${big.nickname}: lớp 1` },
          { value: 'tieng-anh', label: 'Tiếng Anh' },
          { value: 'tri-em', label: `${little.nickname}: chơi` },
        ]}
      />
      {current === 'lo-trinh' && <Roadmap child={big} />}
      {current === 'tieng-anh' && <English child={data.children.find((c) => c.concernTags.includes('tieng-anh')) ?? big} />}
      {current === 'tri-em' && <LittlePlay child={little} big={big} />}
    </>
  );
}

function Roadmap({ child }: { child: Child }) {
  const { data } = useStore();
  const records = data.lessons.filter((l) => l.childId === child.id);
  const progress = curriculumProgress(sessions, records);
  const next = nextSession(sessions, records);
  const status = reviewStatus(sessions, records);
  const doneIds = new Map(records.map((r) => [r.sessionId, r]));

  return (
    <>
      <div className="card">
        <div className="row">
          <div className="grow">
            <div className="muted small bold">LỘ TRÌNH TIỀN TIỂU HỌC · 12 TUẦN</div>
            <div className="bignum">{progress.done}/{progress.total} buổi</div>
          </div>
          {progress.needReview > 0 && <span className="chip warn">{progress.needReview} mục cần ôn</span>}
        </div>
        <div className="progress mt" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${progress.percent}%` }} /></div>
        <p className="muted small mt">Soạn theo sức của con hiện giờ: đã thuộc mặt chữ, số, biết đếm → học đánh vần, tính và <b>tập viết chữ thường</b> (trọng tâm). Mỗi tuần 5 buổi, 30–40 phút. Phần nào con làm được ngay ở “Thử nhanh” thì mẹ bỏ qua; chưa thuộc thì học chậm lại.</p>
      </div>

      {next ? (
        <div className="card" style={{ border: '2px solid var(--primary)' }}>
          <div className="muted small bold">BUỔI TIẾP THEO · TUẦN {next.week} · BUỔI {next.session}</div>
          <h2 className="mt">{next.title}</h2>
          <p className="muted">{next.minutes} phút · Trò chơi: {next.game.name}</p>
          <button className="btn block mt" onClick={() => go(`/hoc/buoi/${next.id}`)}>Mở giáo án buổi này</button>
        </div>
      ) : (
        <div className="note ok mb">🎉 {child.nickname} đã học xong cả 60 buổi. Sẵn sàng vào lớp 1!</div>
      )}

      {curriculumWeeks.map((w) => {
        const done = w.sessions.filter((s) => doneIds.has(s.id)).length;
        return (
          <details key={w.week} className="card" open={next?.week === w.week}>
            <summary>
              <span>Tuần {w.week}: {w.title}</span>
              <span className={`chip ${done === w.sessions.length ? 'ok' : ''}`}>{done}/{w.sessions.length}</span>
            </summary>
            <p className="muted small">Tiếng Việt: {w.focus.tiengViet}. Toán: {w.focus.toan}. Viết: {w.focus.viet}.</p>
            <ul className="list">
              {w.sessions.map((s) => {
                const rec = doneIds.get(s.id);
                const needs = s.reviewItems.filter((i) => status.get(i.id)?.rating === 'can-on').length;
                return (
                  <li key={s.id}>
                    <button className="row" style={{ border: 0, background: 'none', width: '100%', textAlign: 'left', padding: 0, minHeight: 44 }} onClick={() => go(`/hoc/buoi/${s.id}`)}>
                      <span style={{ width: 28 }} aria-hidden>{rec ? '✅' : next?.id === s.id ? '▶️' : '○'}</span>
                      <span className="grow">
                        Buổi {s.session}: {s.title}
                        {rec && <span className="muted small"> · {formatShort(rec.date)}</span>}
                      </span>
                      {needs > 0 && <span className="chip warn">cần ôn</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </>
  );
}

function English({ child }: { child: Child }) {
  const { data, save, remove } = useStore();
  const [addClass, setAddClass] = useState(false);
  const [hwText, setHwText] = useState('');
  const [hwDue, setHwDue] = useState('');
  const classes = data.englishClasses.filter((c) => c.childId === child.id).sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
  const homework = data.englishHomework.filter((h) => h.childId === child.id).sort((a, b) => Number(a.done) - Number(b.done) || b.date.localeCompare(a.date));

  const addHomework = async () => {
    if (!hwText.trim()) return;
    await save('englishHomework', { id: newId('bt'), childId: child.id, date: todayISO(), text: hwText.trim(), due: hwDue || undefined, done: false });
    setHwText('');
    setHwDue('');
    toast('Đã thêm bài tập');
  };
  const toggle = async (h: EnglishHomework) => {
    await save('englishHomework', { ...h, done: !h.done });
    // Bài tập xong thì tick luôn gợi ý tương ứng ở màn hình Hôm nay.
    const log = data.days.find((d) => d.childId === child.id && d.date === todayISO());
    if (log && !h.done && log.suggestions.some((s) => s.id === `bt-ta:${h.id}` && !s.done)) {
      await save('days', { ...log, suggestions: log.suggestions.map((s) => (s.id === `bt-ta:${h.id}` ? { ...s, done: true } : s)) });
    }
  };

  return (
    <>
      <div className="card">
        <h2>Lịch học ở trung tâm · {child.nickname}</h2>
        {classes.length === 0 && <p className="muted">Chưa có buổi nào. Mẹ nhập thứ và giờ học để app đưa vào lịch hằng ngày.</p>}
        <ul className="list">
          {classes.map((c) => (
            <li key={c.id} className="row">
              <span className="grow"><b>{WEEKDAY_NAMES[c.weekday]}</b> · {c.start}–{c.end}{c.place && <><br /><span className="muted small">{c.place}</span></>}</span>
              <button className="btn sm ghost" onClick={async () => { if (await confirmDialog('Xóa buổi học này?')) void remove('englishClasses', c.id); }}>Xóa</button>
            </li>
          ))}
        </ul>
        <button className="btn sm mt" onClick={() => setAddClass(true)}>＋ Thêm buổi học</button>
      </div>

      <div className="card">
        <h2>Bài tập về nhà</h2>
        <Field label="Cô giao bài gì?"><input value={hwText} placeholder="vd: Tô và đọc 5 từ con vật, trang 12" onChange={(e) => setHwText(e.target.value)} /></Field>
        <Field label="Hạn nộp (nếu có)"><input type="date" value={hwDue} onChange={(e) => setHwDue(e.target.value)} /></Field>
        <button className="btn block" disabled={!hwText.trim()} onClick={addHomework}>Thêm bài tập</button>
        <ul className="list mt">
          {homework.map((h) => (
            <li key={h.id} className={`todo${h.done ? ' done' : ''}`} style={{ borderBottom: '1px solid var(--line)' }}>
              <button className="box" style={{ background: h.done ? undefined : '#fff' }} aria-pressed={h.done} aria-label={h.done ? 'Bỏ đánh dấu' : 'Đánh dấu đã làm'} onClick={() => void toggle(h)}>{h.done ? '✓' : ''}</button>
              <div className="grow">
                <div className="txt">{h.text}</div>
                <div className="muted small">Giao ngày {formatVN(h.date)}{h.due ? ` · hạn ${formatVN(h.due)}` : ''}</div>
              </div>
              <button className="btn sm ghost" onClick={() => void remove('englishHomework', h.id)}>Xóa</button>
            </li>
          ))}
        </ul>
        <p className="muted small mt">Mục tiếng Anh chỉ ghi lịch và bài tập của trung tâm; app không tự soạn bài tiếng Anh.</p>
      </div>

      {addClass && <ClassSheet child={child} onClose={() => setAddClass(false)} onSave={async (c) => { await save('englishClasses', c); setAddClass(false); toast('Đã thêm vào lịch'); }} />}
    </>
  );
}

function ClassSheet({ child, onClose, onSave }: { child: Child; onClose: () => void; onSave: (c: Omit<EnglishClass, 'updatedAt'>) => void }) {
  const [weekday, setWeekday] = useState(6);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:30');
  const [place, setPlace] = useState('');
  return (
    <Sheet title={`Buổi tiếng Anh · ${child.nickname}`} onClose={onClose}>
      <div className="field">
        <span>Thứ</span>
        <div className="chips">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} className={`chipbtn${weekday === d ? ' on' : ''}`} aria-pressed={weekday === d} onClick={() => setWeekday(d)}>{WEEKDAY_NAMES[d]}</button>)}
        </div>
      </div>
      <div className="two">
        <Field label="Bắt đầu"><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Kết thúc"><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>
      <Field label="Tên trung tâm (không bắt buộc)"><input value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
      <button className="btn block" disabled={!start || !end || end <= start} onClick={() => onSave({ id: newId('ta'), childId: child.id, weekday, start, end, place: place.trim() || undefined })}>Lưu</button>
    </Sheet>
  );
}

const GROUP_LABEL: Record<string, string> = {
  'van-dong-tinh': 'Khéo tay',
  'doi-song': 'Tự làm việc nhỏ',
  'phan-loai': 'Phân loại',
  'nhan-thuc': 'Tư duy',
  'ngon-ngu': 'Ngôn ngữ',
  'van-dong': 'Vận động',
};

function LittlePlay({ child, big }: { child: Child; big: Child }) {
  const [group, setGroup] = useState<string>('tat-ca');
  const today = todayISO();
  const start = hashSeed(`${child.id}|${today}`) % playActivities.length;
  const picks = [0, 7, 14].map((o) => playActivities[(start + o) % playActivities.length]);
  const list = group === 'tat-ca' ? playActivities : playActivities.filter((a) => a.group === group);
  return (
    <>
      <div className="note info mb">Mỗi hoạt động chỉ 5–10 phút. Khi mẹ dạy {big.nickname}, mỗi giáo án đã có sẵn 3–4 việc cho {child.nickname} ngồi cạnh và 1–2 việc hai anh em làm chung.</div>
      <div className="card">
        <h2>Gợi ý hôm nay cho {child.nickname}</h2>
        {picks.map((a) => <ActivityItem key={a.id} a={a} />)}
      </div>
      <div className="card">
        <h2>Tất cả hoạt động</h2>
        <div className="chips mb">
          <button className={`chipbtn${group === 'tat-ca' ? ' on' : ''}`} onClick={() => setGroup('tat-ca')}>Tất cả</button>
          {Object.entries(GROUP_LABEL).map(([g, label]) => <button key={g} className={`chipbtn${group === g ? ' on' : ''}`} onClick={() => setGroup(g)}>{label}</button>)}
        </div>
        {list.map((a) => <ActivityItem key={a.id} a={a} />)}
      </div>
    </>
  );
}

export function ActivityItem({ a }: { a: { name: string; minutes: number; materials?: string[]; how: string; safety?: string; quiet?: boolean } }) {
  return (
    <details style={{ borderBottom: '1px solid var(--line)' }}>
      <summary><span>{a.name} <span className="muted small">· {a.minutes} phút</span></span></summary>
      <div style={{ paddingBottom: 12 }}>
        <p>{a.how}</p>
        {a.materials && a.materials.length > 0 && <p className="muted small">Đồ dùng: {a.materials.join(', ')}</p>}
        {a.safety && <p className="chip warn" style={{ whiteSpace: 'normal', marginTop: 6 }}>⚠ {a.safety}</p>}
      </div>
    </details>
  );
}
