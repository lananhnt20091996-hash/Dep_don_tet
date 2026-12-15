// Lịch hằng ngày: khung giờ mặc định theo tuổi cho ngày đi học và ngày ở nhà, mẹ chỉnh được từng mục.
import { useState } from 'react';
import type { BlockType, Child, Schedule, ScheduleBlock } from '../types';
import { newId, useStore } from '../state/store';
import { bandOf, blocksFor, dayKind, type DayKind } from '../state/selectors';
import {
  buildDaySchedule, checkSchedule, DEFAULT_SCHOOL_DAYS, defaultBlocks, defaultSchoolBlocks, SCHEDULE_TEMPLATE_VERSION, scheduleTotals, sortBlocks,
} from '../engine/schedule';
import { scheduleTypes } from '../data';
import { todayISO, WEEKDAY_NAMES } from '../lib/date';
import { ChildTabs, Field, Seg, Sheet, TopBar, confirmDialog, parseNumber, toast } from '../components/ui';
import { go } from '../lib/router';

const EDITABLE_TYPES = Object.keys(scheduleTypes).filter((t) => t !== 'tieng-anh') as BlockType[];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const SHORT_DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function ScheduleScreen() {
  const { data, save } = useStore();
  const [childId, setChildId] = useState(data.children[0]?.id ?? '');
  const today = todayISO();
  const first = data.children.find((c) => c.id === childId);
  const [kind, setKind] = useState<DayKind>(first ? dayKind(data, first, today) : 'di-hoc');
  const [editing, setEditing] = useState<ScheduleBlock | null>(null);
  const child = first;
  if (!child) return null;
  const band = bandOf(child, today);
  const saved = data.schedules.find((s) => s.childId === child.id);
  const schoolDays = saved?.schoolDays ?? DEFAULT_SCHOOL_DAYS;
  const schoolOff = !!saved?.schoolOff;
  const blocks = sortBlocks(blocksFor(data, child, kind, today));
  const check = checkSchedule(band, scheduleTotals(blocks));
  const classes = data.englishClasses.filter((c) => c.childId === child.id);
  const isSchool = kind === 'di-hoc';

  /** Ghi lịch: giữ nguyên phần còn lại, chỉ đổi những gì truyền vào. */
  const persist = (patch: Partial<Pick<Schedule, 'bandId' | 'blocks' | 'schoolBlocks' | 'schoolDays' | 'schoolOff'>>) =>
    save('schedules', {
      id: child.id,
      childId: child.id,
      bandId: saved?.bandId ?? band.id,
      blocks: saved?.blocks ?? defaultBlocks(band),
      schoolBlocks: saved?.schoolBlocks ?? defaultSchoolBlocks(band),
      schoolDays,
      schoolOff,
      templateVersion: saved?.templateVersion ?? SCHEDULE_TEMPLATE_VERSION,
      ...patch,
    });
  const persistBlocks = (next: ScheduleBlock[]) => persist(isSchool ? { schoolBlocks: sortBlocks(next) } : { blocks: sortBlocks(next) });
  const toggleDay = (d: number) =>
    persist({ schoolDays: schoolDays.includes(d) ? schoolDays.filter((x) => x !== d) : [...schoolDays, d].sort() });

  // Ngày có tiếng Anh: giờ ngủ có thể lùi lại – tính sẵn để mẹ thấy.
  const englishNotes = classes
    .slice()
    .sort((a, b) => WEEK_ORDER.indexOf(a.weekday) - WEEK_ORDER.indexOf(b.weekday))
    .map((c) => {
      const school = !schoolOff && schoolDays.includes(c.weekday);
      const day = buildDaySchedule(blocksFor(data, child, school ? 'di-hoc' : 'o-nha', today), classes, c.weekday);
      return { c, bed: day.find((b) => b.type === 'di-ngu')?.time, sleep: checkSchedule(band, scheduleTotals(day)).sleep };
    });

  return (
    <>
      <TopBar title="Lịch hằng ngày" backTo="/them" />
      <ChildTabs items={data.children} value={childId} onChange={setChildId} />

      {saved && saved.bandId !== band.id && (
        <div className="note warn mb">
          {child.nickname} đã sang độ tuổi mới ({band.label}). Mẹ có muốn dùng khung giờ gợi ý cho tuổi này không?
          <div className="row mt">
            <button className="btn sm" onClick={() => { void persist({ bandId: band.id, blocks: defaultBlocks(band), schoolBlocks: defaultSchoolBlocks(band) }); toast('Đã đổi sang khung giờ mới'); }}>Dùng khung mới</button>
            <button className="btn sm ghost" onClick={() => void persist({ bandId: band.id })}>Giữ lịch cũ</button>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Ngày đi học của {child.nickname}</h2>
        <div className="chips">
          {WEEK_ORDER.map((d) => (
            <button key={d} className={`chipbtn${schoolDays.includes(d) ? ' on' : ''}`} aria-pressed={schoolDays.includes(d)} aria-label={WEEKDAY_NAMES[d]} disabled={schoolOff} onClick={() => void toggleDay(d)}>
              {SHORT_DAY[d]}
            </button>
          ))}
        </div>
        <label className="row mt" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={schoolOff} onChange={(e) => void persist({ schoolOff: e.target.checked })} style={{ width: 22, height: 22 }} />
          <span className="grow">Đang nghỉ học dài ngày (hè, Tết) – mọi ngày dùng lịch ở nhà</span>
        </label>
      </div>

      <Seg value={kind} onChange={setKind} options={[{ value: 'di-hoc', label: '🏫 Ngày đi học' }, { value: 'o-nha', label: '🏠 Ngày ở nhà' }]} />

      <div className="card">
        <h2>Mục tiêu cho {band.label.toLowerCase()}</h2>
        <div className="stack">
          {[check.sleep, check.active, check.screen].map((c) => (
            <div key={c.text} className="row">
              <span className={`chip ${c.ok ? 'ok' : 'warn'}`}>{c.ok ? '✓ Đạt' : 'Chưa đạt'}</span>
              <span className="grow">{c.text}</span>
            </div>
          ))}
          <p className="muted small">{band.activityNote} Màn hình (tivi, điện thoại) dưới 1 giờ/ngày.</p>
          {isSchool && <p className="muted small">Giờ ngủ trưa và vận động ở trường là số ước tính. Mẹ chạm vào mục “Ở trường” để sửa cho đúng với lớp của con.</p>}
        </div>
      </div>

      <div className="card">
        <h2>{isSchool ? 'Khung giờ ngày đi học' : 'Khung giờ ngày ở nhà'}</h2>
        <p className="muted small mb">Chạm vào một mục để sửa giờ, tên hoặc xóa.</p>
        <ul className="timeline">
          {blocks.map((b) => (
            <li key={b.id} onClick={() => setEditing(b)} style={{ cursor: 'pointer' }}>
              <span className="t">{b.time}</span>
              <span className="grow">{scheduleTypes[b.type]?.icon} {b.label}{b.minutes > 0 && <span className="muted small"> · {durationText(b.minutes)}</span>}</span>
              <span className="muted" aria-hidden>✎</span>
            </li>
          ))}
        </ul>
        <div className="row wrap mt">
          <button className="btn sm" onClick={() => setEditing({ id: '', time: isSchool ? '17:30' : '15:00', minutes: 30, type: 'khac', label: '' })}>＋ Thêm mục</button>
          <button
            className="btn sm ghost"
            onClick={async () => {
              if (await confirmDialog(`Đặt lại lịch ${isSchool ? 'ngày đi học' : 'ngày ở nhà'} của ${child.nickname} về khung giờ mặc định cho ${band.label.toLowerCase()}?`, 'Đặt lại')) {
                void persist(isSchool ? { bandId: band.id, schoolBlocks: defaultSchoolBlocks(band) } : { bandId: band.id, blocks: defaultBlocks(band) });
                toast('Đã đặt lại lịch mặc định');
              }
            }}
          >
            Đặt lại mặc định
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Ngày học tiếng Anh ở trung tâm</h2>
        {classes.length === 0 ? (
          <p className="muted">Chưa có buổi nào. Ngày có tiếng Anh, lịch sẽ tự thêm buổi ở trung tâm và bỏ giờ học ở nhà.</p>
        ) : (
          <>
            <ul className="list">
              {englishNotes.map(({ c, bed }) => (
                <li key={c.id}>🔤 {WEEKDAY_NAMES[c.weekday]} · {c.start}–{c.end}{c.place ? ` · ${c.place}` : ''}{bed && <span className="muted small"> · đi ngủ {bed}</span>}</li>
              ))}
            </ul>
            <p className="muted small mt">Ngày có tiếng Anh: không học ở nhà; nếu tan học muộn thì lịch tự lùi giờ ngủ đến sau khi tan 30 phút.</p>
            {englishNotes.some((n) => !n.sleep.ok) && (
              <div className="note warn mt">Những ngày có tiếng Anh con ngủ ít hơn mục tiêu ({englishNotes.find((n) => !n.sleep.ok)?.sleep.text}). Mẹ cho con ngủ bù buổi trưa hoặc đi ngủ sớm hơn vào các ngày còn lại.</div>
            )}
          </>
        )}
        <button className="btn sm soft mt" onClick={() => go('/hoc/tieng-anh')}>{classes.length === 0 ? 'Nhập lịch tiếng Anh' : 'Sửa lịch tiếng Anh'}</button>
      </div>

      <button className="btn block ghost mb" onClick={() => go('/them/nhac-viec')}>🔔 Cài nhắc việc theo lịch</button>

      {editing && (
        <BlockSheet
          child={child}
          block={editing}
          onClose={() => setEditing(null)}
          onSave={(b) => {
            const next = b.id ? blocks.map((x) => (x.id === b.id ? b : x)) : [...blocks, { ...b, id: newId('b') }];
            void persistBlocks(next);
            setEditing(null);
          }}
          onDelete={(id) => {
            void persistBlocks(blocks.filter((x) => x.id !== id));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function durationText(minutes: number): string {
  if (minutes < 120) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}

function BlockSheet({ child, block, onClose, onSave, onDelete }: {
  child: Child;
  block: ScheduleBlock;
  onClose: () => void;
  onSave: (b: ScheduleBlock) => void;
  onDelete: (id: string) => void;
}) {
  const [b, setB] = useState(block);
  const noDuration = b.type === 'di-ngu';
  const atSchool = b.type === 'truong';
  return (
    <Sheet title={block.id ? `Sửa lịch · ${child.nickname}` : `Thêm mục · ${child.nickname}`} onClose={onClose}>
      <Field label="Loại việc">
        <select value={b.type} onChange={(e) => setB({ ...b, type: e.target.value as BlockType })}>
          {EDITABLE_TYPES.map((t) => <option key={t} value={t}>{scheduleTypes[t].icon} {scheduleTypes[t].label}</option>)}
        </select>
      </Field>
      <Field label="Tên việc">
        <input value={b.label} placeholder={scheduleTypes[b.type]?.label} onChange={(e) => setB({ ...b, label: e.target.value })} />
      </Field>
      <div className="two">
        <Field label="Giờ bắt đầu"><input type="time" value={b.time} onChange={(e) => setB({ ...b, time: e.target.value })} /></Field>
        {!noDuration && (
          <Field label="Kéo dài (phút)">
            <input type="number" inputMode="numeric" min={0} max={720} value={b.minutes} onChange={(e) => setB({ ...b, minutes: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        )}
      </div>
      {atSchool && (
        <div className="two">
          <Field label="Ngủ trưa ở trường (phút)" hint="ước tính">
            <input inputMode="numeric" value={b.napMinutes ?? ''} onChange={(e) => setB({ ...b, napMinutes: parseNumber(e.target.value) })} />
          </Field>
          <Field label="Vận động ở trường (phút)" hint="ước tính">
            <input inputMode="numeric" value={b.activeMinutes ?? ''} onChange={(e) => setB({ ...b, activeMinutes: parseNumber(e.target.value) })} />
          </Field>
        </div>
      )}
      <button
        className="btn block"
        disabled={!b.time}
        onClick={() => onSave({
          ...b,
          minutes: noDuration ? 0 : b.minutes,
          label: b.label.trim() || scheduleTypes[b.type].label,
          napMinutes: atSchool ? Math.max(0, Math.round(b.napMinutes ?? 0)) : undefined,
          activeMinutes: atSchool ? Math.max(0, Math.round(b.activeMinutes ?? 0)) : undefined,
        })}
      >
        Lưu
      </button>
      {block.id && <button className="btn block danger mt" onClick={() => onDelete(block.id)}>Xóa mục này</button>}
    </Sheet>
  );
}
