// Học tập: lộ trình tiền tiểu học của anh, tiếng Anh ở trung tâm, học qua chơi của em.
import { useState } from 'react';
import type { Child, CurriculumPart, EnglishClass, EnglishHomework, LessonRecord, Session } from '../types';
import { newId, useStore } from '../state/store';
import { curriculumWeeks, playActivities, sessions } from '../data';
import { RESULT_LABEL, SUBJECTS, curriculumProgress, logsOf, partId, partStatus, todayPlan, type Pace } from '../engine/review';
import { SUBJECT_LABEL } from './SessionScreen';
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

const PACE_LABEL: Record<Pace, { text: string; cls: string }> = {
  nhanh: { text: 'con đang đi nhanh', cls: 'ok' },
  vua: { text: 'đúng nhịp', cls: '' },
  cham: { text: 'cần chậm lại', cls: 'warn' },
};
const RESULT_ICON = { tot: '✅', 'can-on': '🔁', 'hoc-lai': '⏳' } as const;

function Roadmap({ child }: { child: Child }) {
  const { data } = useStore();
  const records = data.lessons.filter((l) => l.childId === child.id && !l.deleted);
  const progress = curriculumProgress(sessions, records);
  const plan = todayPlan(sessions, records);
  const status = partStatus(sessions, records);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const items = new Map(sessions.flatMap((s) => s.parts.map((p) => [partId(s.id, p.subject), p] as const)));
  const diary = [...records].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  const minutes = plan.reduce((sum, p) => sum + p.item.part.minutes, 0) + 5;

  return (
    <>
      <div className="card">
        <div className="row">
          <div className="grow">
            <div className="muted small bold">LỘ TRÌNH LINH ĐỘNG THEO SỨC CỦA CON</div>
            <div className="bignum">{progress.done}/{progress.total} nhiệm vụ</div>
          </div>
          {progress.needReview > 0 && <span className="chip warn">{progress.needReview} mục cần ôn</span>}
        </div>
        {SUBJECTS.map((s) => {
          const sp = progress.bySubject[s];
          return (
            <div key={s} className="mt">
              <div className="row small">
                <span className="grow"><b>{SUBJECT_LABEL[s]}</b> · {sp.done}/{sp.total}</span>
                {sp.done + (sp.current ? 0 : 1) > 0 && <span className={`chip ${PACE_LABEL[sp.pace].cls}`}>{PACE_LABEL[sp.pace].text}</span>}
              </div>
              <div className="progress" role="progressbar" aria-label={SUBJECT_LABEL[s]} aria-valuenow={sp.done} aria-valuemin={0} aria-valuemax={sp.total}><div style={{ width: `${(sp.done / Math.max(sp.total, 1)) * 100}%` }} /></div>
            </div>
          );
        })}
        <p className="muted small mt">Ba môn đi theo nhịp riêng. Mỗi nhiệm vụ mẹ chấm <b>Tốt · Cần ôn · Chưa được</b> và ghi chú; bài hôm sau app soạn theo đó: chưa được thì học lại, làm được ngay thì cho thử phần kế tiếp.</p>
      </div>

      {plan.length > 0 ? (
        <div className="card" style={{ border: '2px solid var(--primary)' }}>
          <div className="muted small bold">BÀI HÔM NAY · KHOẢNG {minutes} PHÚT</div>
          <ul className="list">
            {plan.map((p) => (
              <li key={p.item.partId}>
                <b>{SUBJECT_LABEL[p.item.subject]}:</b> {p.item.part.content}
                {p.repeat && <span className="chip warn" style={{ marginLeft: 6 }}>học lại</span>}
                {p.last?.note && <div className="muted small">Mẹ ghi {formatShort(p.last.date)}: “{p.last.note}”</div>}
              </li>
            ))}
          </ul>
          <button className="btn block mt" onClick={() => go('/hoc/hom-nay')}>Mở bài hôm nay</button>
        </div>
      ) : (
        <div className="note ok mb">🎉 {child.nickname} đã đi hết cả ba môn. Sẵn sàng vào lớp 1!</div>
      )}

      <div className="card">
        <h2>Nhật ký dạy</h2>
        {diary.length === 0 && <p className="muted">Chưa có lần học nào. Sau mỗi bài, đánh giá và ghi chú của mẹ hiện ở đây để mẹ xem lại hướng dạy.</p>}
        <ul className="list">
          {diary.slice(0, 6).map((r) => <DiaryRow key={r.id} r={r} byId={byId} items={items} />)}
        </ul>
        {diary.length > 6 && (
          <details>
            <summary><span>Xem {diary.length - 6} lần học cũ hơn</span></summary>
            <ul className="list">{diary.slice(6).map((r) => <DiaryRow key={r.id} r={r} byId={byId} items={items} />)}</ul>
          </details>
        )}
      </div>

      <div className="section-title">Kho giáo án 12 tuần (mẹ xem trước hoặc dạy thẳng một buổi)</div>
      {curriculumWeeks.map((w) => {
        const all = w.sessions.flatMap((s) => s.parts.map((p) => status.get(partId(s.id, p.subject))));
        const done = all.filter((st) => st && st.result !== 'hoc-lai').length;
        return (
          <details key={w.week} className="card">
            <summary>
              <span>Tuần {w.week}: {w.title}</span>
              <span className={`chip ${done === all.length ? 'ok' : ''}`}>{done}/{all.length}</span>
            </summary>
            <p className="muted small">Tiếng Việt: {w.focus.tiengViet}. Toán: {w.focus.toan}. Viết: {w.focus.viet}.</p>
            <ul className="list">
              {w.sessions.map((s) => (
                <li key={s.id}>
                  <button className="row" style={{ border: 0, background: 'none', width: '100%', textAlign: 'left', padding: 0, minHeight: 44 }} onClick={() => go(`/hoc/buoi/${s.id}`)}>
                    <span className="grow">Buổi {s.session}: {s.title}</span>
                    <span className="dots3" aria-label="Kết quả Tiếng Việt, Toán, Tập viết">
                      {s.parts.map((p) => {
                        const st = status.get(partId(s.id, p.subject));
                        return <span key={p.subject}>{st ? RESULT_ICON[st.result] : '○'}</span>;
                      })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </>
  );
}

function DiaryRow({ r, byId, items }: { r: LessonRecord; byId: Map<string, Session>; items: Map<string, CurriculumPart> }) {
  const logs = logsOf(r, byId);
  return (
    <li>
      <button className="row" style={{ border: 0, background: 'none', width: '100%', textAlign: 'left', padding: 0, alignItems: 'flex-start' }} onClick={() => go(`/hoc/nhat-ky/${r.id}`)}>
        <span className="grow">
          <b>{formatVN(r.date)}</b>
          {logs.map((l) => (
            <span key={l.partId} className="small" style={{ display: 'block' }}>
              {RESULT_ICON[l.result]} {SUBJECT_LABEL[l.subject]}: {items.get(l.partId)?.content ?? l.partId} – {l.skipped ? 'đã biết, bỏ qua' : RESULT_LABEL[l.result]}
              {l.note && <span className="muted"> · “{l.note}”</span>}
            </span>
          ))}
          {r.note && <span className="muted small" style={{ display: 'block' }}>Ghi chú chung: {r.note}</span>}
        </span>
        <span className="chip">Sửa ›</span>
      </button>
    </li>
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
