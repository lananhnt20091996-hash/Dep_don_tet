// Màn hình chính "Hôm nay": mỗi bé một thẻ – tuổi, lịch trong ngày, 3–5 gợi ý, ghi chú cuối ngày.
import { useEffect, useState } from 'react';
import type { Child, DayLog, DayNote, DaySuggestion } from '../types';
import { useStore } from '../state/store';
import { cheerFor, dayBlocks, findDayLog, hasEnglishOn, newDayLog, suggestionsFor } from '../state/selectors';
import { calcAge, daysToBirthday, formatAge } from '../engine/age';
import { currentAndNext } from '../engine/schedule';
import { SOURCE_LABEL } from '../engine/suggestions';
import { addDays, formatLong, nowMinutes, timeToMinutes, todayISO } from '../lib/date';
import { scheduleTypes } from '../data';
import { Avatar, Field, Seg, Sheet, TopBar, parseNumber, toast } from '../components/ui';
import { go } from '../lib/router';

function useNow(): number {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Today() {
  const { data, save } = useStore();
  const [which, setWhich] = useState<'hom-nay' | 'ngay-mai'>('hom-nay');
  const today = todayISO();
  const date = which === 'hom-nay' ? today : addDays(today, 1);

  // Tạo nhật ký hôm nay (kèm gợi ý) một lần cho mỗi bé, sau đó gợi ý giữ nguyên cả ngày.
  useEffect(() => {
    for (const child of data.children) {
      if (!findDayLog(data, child.id, today)) void save('days', newDayLog(data, child, today));
    }
  }, [data, today, save]);

  return (
    <>
      <TopBar title={which === 'hom-nay' ? 'Hôm nay' : 'Ngày mai'} sub={formatLong(date)} />
      <Seg value={which} onChange={setWhich} options={[{ value: 'hom-nay', label: 'Hôm nay' }, { value: 'ngay-mai', label: 'Xem trước ngày mai' }]} />
      {data.children.map((child) => (
        <ChildCard key={child.id} child={child} date={date} isToday={which === 'hom-nay'} />
      ))}
    </>
  );
}

function ChildCard({ child, date, isToday }: { child: Child; date: string; isToday: boolean }) {
  const { data, save } = useStore();
  const now = useNow();
  const [showAll, setShowAll] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const age = calcAge(child.birthDate, date);
  const blocks = dayBlocks(data, child, date);
  const log = isToday ? findDayLog(data, child.id, date) : undefined;
  // Gợi ý của hôm nay được chốt từ sáng. Nếu sau đó mẹ thêm buổi tiếng Anh vào đúng hôm nay
  // thì ẩn gợi ý học bài ở nhà chưa làm (ngày có tiếng Anh không học ở nhà).
  const englishToday = hasEnglishOn(data, child, date);
  const suggestions: DaySuggestion[] = isToday
    ? (log?.suggestions ?? []).filter((s) => s.done || !(englishToday && s.id.startsWith('bai-hoc:')))
    : suggestionsFor(data, child, date);
  const { current, next } = currentAndNext(blocks, now);
  const bday = daysToBirthday(child.birthDate, date);
  const doneCount = suggestions.filter((s) => s.done).length;
  const expanded = showAll || !isToday;

  const toggle = (s: DaySuggestion) => {
    if (!log) return;
    void save('days', { ...log, suggestions: log.suggestions.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) });
  };
  const toggleBlock = (id: string) => {
    if (!log) return;
    const has = log.doneBlocks.includes(id);
    void save('days', { ...log, doneBlocks: has ? log.doneBlocks.filter((b) => b !== id) : [...log.doneBlocks, id] });
  };
  const noteFilled = log && Object.values(log.note).some((v) => v !== undefined && v !== '');

  return (
    <section className="card" aria-label={child.name}>
      <div className="row child-head">
        <Avatar child={child} />
        <div className="grow">
          <div className="name">{child.nickname} <span className="muted small">· {child.name}</span></div>
          <div className="muted">{formatAge(age)}{bday === 0 ? ' · 🎂 Sinh nhật hôm nay!' : bday <= 30 ? ` · còn ${bday} ngày đến sinh nhật` : ''}</div>
        </div>
      </div>
      {isToday && (log?.cheer ?? cheerFor(child, date)) && <p className="cheer">Lời khen hôm nay: “{log?.cheer ?? cheerFor(child, date)}”</p>}

      <div className="section-title">
        <span>Lịch trong ngày</span>
        {isToday && <button className="linkbtn small" onClick={() => setShowAll(!showAll)}>{showAll ? 'Thu gọn' : 'Xem cả ngày'}</button>}
      </div>
      {isToday && !expanded && (
        <div className="stack">
          <div className="now">
            <div className="label">Bây giờ</div>
            <div className="bold">{current ? `${scheduleTypes[current.type]?.icon ?? ''} ${current.time} · ${current.label}` : 'Chưa đến giờ thức dậy'}</div>
          </div>
          {next && <div className="muted">Tiếp theo: <b>{next.time}</b> · {next.label}</div>}
        </div>
      )}
      {expanded && (
        <ul className="timeline">
          {blocks.map((b) => {
            const isCur = isToday && current?.id === b.id;
            const past = isToday && !isCur && timeToMinutes(b.time) < now;
            const done = log?.doneBlocks.includes(b.id);
            return (
              <li key={b.id} className={isCur ? 'cur' : past ? 'past' : ''}>
                <span className="t">{b.time}</span>
                <span className="grow">{scheduleTypes[b.type]?.icon} {b.label}{b.minutes > 0 && <span className="muted small"> · {b.minutes} phút</span>}</span>
                {isToday && (
                  <button className={`chipbtn${done ? ' on' : ''}`} style={{ minHeight: 34, padding: '2px 10px' }} aria-pressed={!!done} onClick={() => toggleBlock(b.id)}>
                    {done ? '✓ Xong' : 'Xong'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="section-title">
        <span>{isToday ? 'Việc nên làm hôm nay' : 'Gợi ý cho ngày mai'}</span>
        {isToday && suggestions.length > 0 && <span className="chip ok">{doneCount}/{suggestions.length}</span>}
      </div>
      {suggestions.length === 0 && <p className="muted">Đang chuẩn bị gợi ý…</p>}
      {suggestions.map((s) => (
        <div key={s.id} className={`todo${s.done ? ' done' : ''}`}>
          <button className="box" aria-label={s.done ? 'Bỏ đánh dấu' : 'Đánh dấu đã làm'} aria-pressed={s.done} disabled={!isToday} onClick={() => toggle(s)} style={{ background: s.done ? undefined : '#fff' }}>
            {s.done ? '✓' : ''}
          </button>
          <div className="grow">
            <div className="txt">{s.text}</div>
            <div className="meta">
              <span className="chip">{SOURCE_LABEL[s.source]}</span>
              {s.carried && <span className="chip warn">Hôm qua chưa làm</span>}
              {s.link && <button className="chip info" style={{ border: 0 }} onClick={() => go(s.link!)}>Mở ›</button>}
            </div>
          </div>
        </div>
      ))}

      {isToday && log && (
        <button className={`btn block mt ${noteFilled ? 'soft' : 'ghost'}`} onClick={() => setNoteOpen(true)}>
          {noteFilled ? '✎ Sửa ghi chú cuối ngày' : '＋ Ghi chú cuối ngày'}
        </button>
      )}
      {noteOpen && log && <NoteSheet child={child} log={log} onClose={() => setNoteOpen(false)} />}
    </section>
  );
}

const EAT = [{ v: 'tot', l: '😋 Ăn tốt' }, { v: 'vua', l: '🙂 Vừa' }, { v: 'kem', l: '😕 Ăn kém' }] as const;
const MOOD = [{ v: 'vui', l: '😄 Vui' }, { v: 'binh-thuong', l: '🙂 Bình thường' }, { v: 'cau', l: '😣 Hay cáu' }] as const;

function NoteSheet({ child, log, onClose }: { child: Child; log: DayLog; onClose: () => void }) {
  const { save } = useStore();
  const [note, setNote] = useState<DayNote>(log.note);
  const [sleep, setSleep] = useState(log.note.sleepHours?.toString().replace('.', ',') ?? '');
  const [active, setActive] = useState(log.note.activeMinutes?.toString() ?? '');
  const [screen, setScreen] = useState(log.note.screenMinutes?.toString() ?? '');

  const submit = async () => {
    await save('days', {
      ...log,
      note: { ...note, sleepHours: parseNumber(sleep), activeMinutes: parseNumber(active), screenMinutes: parseNumber(screen) },
    });
    toast('Đã lưu ghi chú');
    onClose();
  };

  return (
    <Sheet title={`Ghi chú cuối ngày · ${child.nickname}`} onClose={onClose}>
      <div className="field">
        <span>Ăn</span>
        <div className="chips">
          {EAT.map((o) => <button key={o.v} className={`chipbtn${note.eat === o.v ? ' on' : ''}`} onClick={() => setNote({ ...note, eat: note.eat === o.v ? undefined : o.v })}>{o.l}</button>)}
        </div>
      </div>
      <div className="field">
        <span>Tâm trạng</span>
        <div className="chips">
          {MOOD.map((o) => <button key={o.v} className={`chipbtn${note.mood === o.v ? ' on' : ''}`} onClick={() => setNote({ ...note, mood: note.mood === o.v ? undefined : o.v })}>{o.l}</button>)}
        </div>
      </div>
      <div className="three">
        <Field label="Ngủ (giờ)" hint="cả đêm + trưa"><input inputMode="decimal" placeholder="11" value={sleep} onChange={(e) => setSleep(e.target.value)} /></Field>
        <Field label="Vận động (phút)"><input inputMode="numeric" placeholder="90" value={active} onChange={(e) => setActive(e.target.value)} /></Field>
        <Field label="Màn hình (phút)"><input inputMode="numeric" placeholder="30" value={screen} onChange={(e) => setScreen(e.target.value)} /></Field>
      </div>
      <Field label="Chuyện đáng nhớ">
        <textarea placeholder="Hôm nay con…" value={note.memo ?? ''} onChange={(e) => setNote({ ...note, memo: e.target.value })} />
      </Field>
      <button className="btn block" onClick={submit}>Lưu ghi chú</button>
    </Sheet>
  );
}
