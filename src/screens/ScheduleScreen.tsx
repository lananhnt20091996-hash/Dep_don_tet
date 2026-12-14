// Lịch hằng ngày: khung giờ mặc định theo tuổi, mẹ chỉnh được từng mục.
import { useState } from 'react';
import type { BlockType, Child, ScheduleBlock } from '../types';
import { newId, useStore } from '../state/store';
import { bandOf, baseBlocks } from '../state/selectors';
import { checkSchedule, defaultBlocks, scheduleTotals, sortBlocks } from '../engine/schedule';
import { scheduleTypes } from '../data';
import { todayISO, WEEKDAY_NAMES } from '../lib/date';
import { ChildTabs, Field, Sheet, TopBar, toast } from '../components/ui';
import { go } from '../lib/router';

const EDITABLE_TYPES = Object.keys(scheduleTypes).filter((t) => t !== 'tieng-anh') as BlockType[];

export function ScheduleScreen() {
  const { data, save } = useStore();
  const [childId, setChildId] = useState(data.children[0]?.id ?? '');
  const [editing, setEditing] = useState<ScheduleBlock | null>(null);
  const child = data.children.find((c) => c.id === childId);
  if (!child) return null;
  const today = todayISO();
  const band = bandOf(child, today);
  const saved = data.schedules.find((s) => s.childId === child.id);
  const blocks = sortBlocks(baseBlocks(data, child, today));
  const check = checkSchedule(band, scheduleTotals(blocks));
  const classes = data.englishClasses.filter((c) => c.childId === child.id);

  const persist = (next: ScheduleBlock[], bandId = saved?.bandId ?? band.id) =>
    save('schedules', { id: child.id, childId: child.id, bandId, blocks: sortBlocks(next) });

  return (
    <>
      <TopBar title="Lịch hằng ngày" backTo="/them" />
      <ChildTabs items={data.children} value={childId} onChange={setChildId} />

      {saved && saved.bandId !== band.id && (
        <div className="note warn mb">
          {child.nickname} đã sang độ tuổi mới ({band.label}). Mẹ có muốn dùng khung giờ gợi ý cho tuổi này không?
          <div className="row mt">
            <button className="btn sm" onClick={() => { void persist(defaultBlocks(band), band.id); toast('Đã đổi sang khung giờ mới'); }}>Dùng khung mới</button>
            <button className="btn sm ghost" onClick={() => void persist(blocks, band.id)}>Giữ lịch cũ</button>
          </div>
        </div>
      )}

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
        </div>
      </div>

      <div className="card">
        <h2>Khung giờ mỗi ngày</h2>
        <p className="muted small mb">Chạm vào một mục để sửa giờ, tên hoặc xóa.</p>
        <ul className="timeline">
          {blocks.map((b) => (
            <li key={b.id} onClick={() => setEditing(b)} style={{ cursor: 'pointer' }}>
              <span className="t">{b.time}</span>
              <span className="grow">{scheduleTypes[b.type]?.icon} {b.label}{b.minutes > 0 && <span className="muted small"> · {b.minutes} phút</span>}</span>
              <span className="muted" aria-hidden>✎</span>
            </li>
          ))}
        </ul>
        <div className="row wrap mt">
          <button className="btn sm" onClick={() => setEditing({ id: '', time: '15:00', minutes: 30, type: 'khac', label: '' })}>＋ Thêm mục</button>
          <button
            className="btn sm ghost"
            onClick={() => {
              if (confirm(`Đặt lại lịch của ${child.nickname} về khung giờ mặc định cho ${band.label.toLowerCase()}?`)) {
                void persist(defaultBlocks(band), band.id);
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
          <ul className="list">
            {classes.sort((a, b) => a.weekday - b.weekday).map((c) => (
              <li key={c.id}>🔤 {WEEKDAY_NAMES[c.weekday]} · {c.start}–{c.end}{c.place ? ` · ${c.place}` : ''}</li>
            ))}
          </ul>
        )}
        <button className="btn sm soft mt" onClick={() => go('/hoc/tieng-anh')}>Nhập lịch tiếng Anh</button>
      </div>

      <button className="btn block ghost mb" onClick={() => go('/them/nhac-viec')}>🔔 Cài nhắc việc theo lịch</button>

      {editing && (
        <BlockSheet
          child={child}
          block={editing}
          onClose={() => setEditing(null)}
          onSave={(b) => {
            const next = b.id ? blocks.map((x) => (x.id === b.id ? b : x)) : [...blocks, { ...b, id: newId('b') }];
            void persist(next);
            setEditing(null);
          }}
          onDelete={(id) => {
            void persist(blocks.filter((x) => x.id !== id));
            setEditing(null);
          }}
        />
      )}
    </>
  );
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
            <input type="number" inputMode="numeric" min={0} max={600} value={b.minutes} onChange={(e) => setB({ ...b, minutes: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        )}
      </div>
      <button
        className="btn block"
        disabled={!b.time}
        onClick={() => onSave({ ...b, minutes: noDuration ? 0 : b.minutes, label: b.label.trim() || scheduleTypes[b.type].label })}
      >
        Lưu
      </button>
      {block.id && <button className="btn block danger mt" onClick={() => onDelete(block.id)}>Xóa mục này</button>}
    </Sheet>
  );
}
