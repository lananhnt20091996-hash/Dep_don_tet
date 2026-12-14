// Tăng trưởng và sức khỏe: số đo + biểu đồ WHO, nhật ký sức khỏe, dinh dưỡng theo tuổi.
// Không có mục tiêm chủng (mẹ chủ động không theo dõi ở app này). Không đưa liều thuốc.
import { useState } from 'react';
import type { Child, HealthEntry, HealthKind, Measurement } from '../types';
import { newId, useStore } from '../state/store';
import { growthOf } from '../state/selectors';
import { calcAge, formatAge } from '../engine/age';
import { ADVICE_LABEL, INDICATOR_NAMES, bmiOf, type Indicator } from '../engine/who';
import { checkDanger } from '../engine/danger';
import { checkupStatus } from '../engine/health';
import { dangerConfig, nutrition, whoSource, whoTables } from '../data';
import { formatVN, todayISO } from '../lib/date';
import { ChildTabs, Disclaimer, Field, Seg, Sheet, TopBar, confirmDialog, formatNumber, parseNumber, toast } from '../components/ui';
import { GrowthChart } from '../components/GrowthChart';
import { go } from '../lib/router';

type Tab = 'tang-truong' | 'nhat-ky' | 'dinh-duong';
const UNITS: Record<Indicator, string> = { chieuCao: 'cm', canNang: 'kg', bmi: 'kg/m²' };

export function HealthScreen({ tab }: { tab?: string }) {
  const { data } = useStore();
  const [childId, setChildId] = useState(data.children[0]?.id ?? '');
  const child = data.children.find((c) => c.id === childId);
  const current: Tab = tab === 'nhat-ky' || tab === 'dinh-duong' ? tab : 'tang-truong';
  if (!child) return null;
  return (
    <>
      <TopBar title="Sức khỏe" sub={`${child.name} · ${formatAge(calcAge(child.birthDate, todayISO()))}`} />
      <ChildTabs items={data.children} value={childId} onChange={setChildId} />
      <Seg
        small
        value={current}
        onChange={(v) => go(v === 'tang-truong' ? '/suc-khoe' : `/suc-khoe/${v}`)}
        options={[{ value: 'tang-truong', label: 'Tăng trưởng' }, { value: 'nhat-ky', label: 'Nhật ký' }, { value: 'dinh-duong', label: 'Dinh dưỡng' }]}
      />
      {current === 'tang-truong' && <Growth child={child} />}
      {current === 'nhat-ky' && <Diary child={child} />}
      {current === 'dinh-duong' && <Nutrition child={child} />}
    </>
  );
}

function Growth({ child }: { child: Child }) {
  const { data, save, remove } = useStore();
  const [indicator, setIndicator] = useState<Indicator>('chieuCao');
  const [adding, setAdding] = useState(false);
  const list = data.measurements.filter((m) => m.childId === child.id).sort((a, b) => b.date.localeCompare(a.date));
  const latest = list[0];
  const growth = growthOf(data, child);
  const adviceClass = growth?.advice === 'hoi-bac-si' ? 'danger' : growth?.advice === 'theo-doi' ? 'warn' : 'ok';

  return (
    <>
      <div className="card">
        <div className="row mb">
          <h2 className="grow">Số đo mới nhất</h2>
          {latest && <span className="muted small">{formatVN(latest.date)}</span>}
        </div>
        {latest ? (
          <div className="three">
            <div className="stat"><div className="k">Chiều cao</div><div className="v">{latest.heightCm ? `${formatNumber(latest.heightCm)} cm` : '—'}</div></div>
            <div className="stat"><div className="k">Cân nặng</div><div className="v">{latest.weightKg ? `${formatNumber(latest.weightKg)} kg` : '—'}</div></div>
            <div className="stat"><div className="k">BMI</div><div className="v">{latest.heightCm && latest.weightKg ? formatNumber(bmiOf(latest.heightCm, latest.weightKg)) : '—'}</div></div>
          </div>
        ) : (
          <p className="muted">Chưa có số đo nào.</p>
        )}
        {growth && (
          <div className={`note ${adviceClass} mt`}>
            <div className="bold">{ADVICE_LABEL[growth.advice]}</div>
            <ul className="steps">
              {growth.results.map((r) => <li key={r.indicator}>{r.text}</li>)}
            </ul>
          </div>
        )}
        <button className="btn block mt" onClick={() => setAdding(true)}>＋ Nhập chiều cao, cân nặng</button>
        <Disclaimer />
      </div>

      <div className="card">
        <h2>{INDICATOR_NAMES[indicator]} theo tuổi – chuẩn WHO bé trai</h2>
        <Seg small value={indicator} onChange={setIndicator} options={(Object.keys(INDICATOR_NAMES) as Indicator[]).map((i) => ({ value: i, label: INDICATOR_NAMES[i] }))} />
        <GrowthChart rows={whoTables[indicator]} indicator={indicator} birthDate={child.birthDate} measurements={list} color={child.color} unit={UNITS[indicator]} />
        <p className="muted small mt">Đường đứt nét là mức trung bình (trung vị). Con nằm trong vùng tô màu là trong khoảng bình thường; điều quan trọng là con lớn đều theo một “kênh” của riêng mình.</p>
        <p className="muted small">{whoSource}</p>
      </div>

      <div className="card">
        <h2>Các lần đo</h2>
        {list.length === 0 && <p className="muted">Chưa có.</p>}
        <ul className="list">
          {list.map((m) => (
            <li key={m.id} className="row">
              <span className="grow">
                <b>{formatVN(m.date)}</b> · {formatAge(calcAge(child.birthDate, m.date))}
                <br />
                <span className="muted">{m.heightCm ? `${formatNumber(m.heightCm)} cm` : ''}{m.heightCm && m.weightKg ? ' · ' : ''}{m.weightKg ? `${formatNumber(m.weightKg)} kg` : ''}</span>
              </span>
              <button className="btn sm ghost" aria-label="Xóa lần đo" onClick={async () => { if (await confirmDialog(`Xóa lần đo ngày ${formatVN(m.date)}?`)) void remove('measurements', m.id); }}>Xóa</button>
            </li>
          ))}
        </ul>
        <p className="muted small mt">Nên đo định kỳ 1–3 tháng/lần, cùng một cái cân và thước, vào buổi sáng.</p>
      </div>

      {adding && (
        <MeasureSheet
          child={child}
          onClose={() => setAdding(false)}
          onSave={async (m) => {
            await save('measurements', m);
            setAdding(false);
            toast('Đã lưu số đo');
          }}
        />
      )}
    </>
  );
}

function MeasureSheet({ child, onClose, onSave }: { child: Child; onClose: () => void; onSave: (m: Omit<Measurement, 'updatedAt'>) => void }) {
  const [date, setDate] = useState(todayISO());
  const [h, setH] = useState('');
  const [w, setW] = useState('');
  const height = parseNumber(h);
  const weight = parseNumber(w);
  const badH = height !== undefined && (height < 40 || height > 200);
  const badW = weight !== undefined && (weight < 2 || weight > 120);
  const valid = (height !== undefined || weight !== undefined) && !badH && !badW && !!date && date <= todayISO() && date >= child.birthDate;
  return (
    <Sheet title={`Số đo · ${child.nickname}`} onClose={onClose}>
      <Field label="Ngày đo"><input type="date" value={date} max={todayISO()} min={child.birthDate} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="two">
        <Field label="Chiều cao (cm)" hint={badH ? 'Số này có vẻ chưa đúng' : undefined}><input inputMode="decimal" placeholder="vd: 109" value={h} onChange={(e) => setH(e.target.value)} /></Field>
        <Field label="Cân nặng (kg)" hint={badW ? 'Số này có vẻ chưa đúng' : undefined}><input inputMode="decimal" placeholder="vd: 17,5" value={w} onChange={(e) => setW(e.target.value)} /></Field>
      </div>
      <button className="btn block" disabled={!valid} onClick={() => onSave({ id: `${child.id}_${date}`, childId: child.id, date, heightCm: height, weightKg: weight })}>Lưu số đo</button>
    </Sheet>
  );
}

const KIND_LABEL: Record<HealthKind, string> = { om: '🤒 Ốm, sốt', thuoc: '💊 Thuốc', kham: '🩺 Đi khám' };

function Diary({ child }: { child: Child }) {
  const { data, save, remove } = useStore();
  const [adding, setAdding] = useState<HealthKind | null>(null);
  const today = todayISO();
  const entries = data.health.filter((h) => h.childId === child.id).sort((a, b) => b.date.localeCompare(a.date));
  const checkup = checkupStatus(entries, today);
  const symptomName = (id: string) => dangerConfig.trieuChung.find((t) => t.id === id)?.ten ?? id;

  return (
    <>
      <div className={`note ${checkup.due ? 'warn' : 'ok'} mb`}>
        <div className="bold">🩺 Khám định kỳ 6 tháng/lần</div>
        {checkup.text}
        {checkup.lastDate && <div className="small">Lần gần nhất: {formatVN(checkup.lastDate)}{checkup.dueDate ? ` · lần tới khoảng ${formatVN(checkup.dueDate)}` : ''}</div>}
      </div>

      <div className="card">
        <h2>Thêm ghi nhận</h2>
        <div className="chips">
          {(Object.keys(KIND_LABEL) as HealthKind[]).map((k) => <button key={k} className="chipbtn" onClick={() => setAdding(k)}>{KIND_LABEL[k]}</button>)}
        </div>
      </div>

      <div className="card">
        <h2>Nhật ký sức khỏe</h2>
        {entries.length === 0 && <p className="muted">Chưa có ghi nhận nào.</p>}
        <ul className="list">
          {entries.map((e) => {
            const danger = e.kind === 'om' ? checkDanger(dangerConfig, e) : { urgent: false, reasons: [] };
            return (
              <li key={e.id}>
                <div className="row">
                  <span className="grow"><b>{formatVN(e.date)}</b> · {KIND_LABEL[e.kind]}{e.checkup ? ' (định kỳ)' : ''}</span>
                  <button className="btn sm ghost" onClick={async () => { if (await confirmDialog('Xóa ghi nhận này?')) void remove('health', e.id); }}>Xóa</button>
                </div>
                <div>{e.title}</div>
                {e.symptoms.length > 0 && <div className="muted small">{e.symptoms.map(symptomName).join(' · ')}</div>}
                {(e.tempC || e.feverDays) && <div className="muted small">{e.tempC ? `Nhiệt độ cao nhất ${formatNumber(e.tempC)}°C` : ''}{e.tempC && e.feverDays ? ' · ' : ''}{e.feverDays ? `sốt ${e.feverDays} ngày` : ''}</div>}
                {e.note && <div className="small">{e.note}</div>}
                {danger.urgent && <div className="chip danger" style={{ marginTop: 6 }}>Có dấu hiệu nguy hiểm – {dangerConfig.khanCap.toLowerCase()}</div>}
              </li>
            );
          })}
        </ul>
        <Disclaimer />
      </div>

      {adding && (
        <HealthSheet
          child={child}
          kind={adding}
          onClose={() => setAdding(null)}
          onSave={async (entry) => {
            await save('health', entry);
            setAdding(null);
            toast('Đã lưu vào nhật ký');
          }}
        />
      )}
    </>
  );
}

function HealthSheet({ child, kind, onClose, onSave }: {
  child: Child; kind: HealthKind; onClose: () => void; onSave: (e: Omit<HealthEntry, 'updatedAt'>) => void;
}) {
  const [date, setDate] = useState(todayISO());
  const [title, setTitle] = useState('');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [temp, setTemp] = useState('');
  const [days, setDays] = useState('');
  const [note, setNote] = useState('');
  const [checkup, setCheckup] = useState(false);
  const tempC = parseNumber(temp);
  const feverDays = parseNumber(days);
  const danger = kind === 'om' ? checkDanger(dangerConfig, { symptoms, tempC, feverDays }) : { urgent: false, reasons: [] };
  const toggle = (id: string) => setSymptoms(symptoms.includes(id) ? symptoms.filter((s) => s !== id) : [...symptoms, id]);
  const defaultTitle = kind === 'om' ? 'Con ốm' : kind === 'thuoc' ? 'Dùng thuốc' : checkup ? 'Khám định kỳ' : 'Đi khám';
  const hasFever = symptoms.includes('sot') || temp !== '' || days !== '';

  return (
    <Sheet title={`${KIND_LABEL[kind]} · ${child.nickname}`} onClose={onClose}>
      {danger.urgent && (
        <div className="urgent mb" role="alert">
          🚨 {dangerConfig.khanCap}
          <small>{danger.reasons.join(' · ')}. Đến cơ sở y tế gần nhất hoặc gọi cấp cứu 115.</small>
        </div>
      )}
      <Field label="Ngày"><input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>

      {kind === 'om' && (
        <>
          <div className="field">
            <span>Triệu chứng thường gặp</span>
            <div className="chips">
              {dangerConfig.trieuChung.filter((t) => !t.nguyHiem).map((t) => (
                <button key={t.id} className={`chipbtn${symptoms.includes(t.id) ? ' on' : ''}`} aria-pressed={symptoms.includes(t.id)} onClick={() => toggle(t.id)}>{t.ten}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Dấu hiệu nguy hiểm (chạm nếu có)</span>
            <div className="chips">
              {dangerConfig.trieuChung.filter((t) => t.nguyHiem).map((t) => (
                <button key={t.id} className={`chipbtn${symptoms.includes(t.id) ? ' on red' : ''}`} aria-pressed={symptoms.includes(t.id)} onClick={() => toggle(t.id)}>{t.ten}</button>
              ))}
            </div>
          </div>
          {hasFever && (
            <div className="two">
              <Field label="Nhiệt độ cao nhất (°C)"><input inputMode="decimal" placeholder="vd: 38,5" value={temp} onChange={(e) => setTemp(e.target.value)} /></Field>
              <Field label="Đã sốt mấy ngày"><input inputMode="numeric" placeholder="vd: 1" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
            </div>
          )}
          {!hasFever && <button className="linkbtn" onClick={() => setTemp(' ')}>＋ Ghi nhiệt độ</button>}
        </>
      )}

      {kind === 'thuoc' && (
        <>
          <Field label="Tên thuốc"><input value={title} placeholder="Tên thuốc bác sĩ kê" onChange={(e) => setTitle(e.target.value)} /></Field>
          <div className="note info mb">App chỉ ghi lại để mẹ nhớ, không gợi ý thuốc hay liều dùng. Dùng thuốc theo đúng chỉ định của bác sĩ hoặc dược sĩ.</div>
        </>
      )}

      {kind === 'kham' && (
        <>
          <button className={`chipbtn mb${checkup ? ' on' : ''}`} aria-pressed={checkup} onClick={() => setCheckup(!checkup)}>{checkup ? '✓ ' : ''}Đây là lần khám định kỳ</button>
          <Field label="Nơi khám / lý do"><input value={title} placeholder="vd: Khám nhi – Bệnh viện…" onChange={(e) => setTitle(e.target.value)} /></Field>
        </>
      )}

      <Field label={kind === 'kham' ? 'Bác sĩ dặn gì' : 'Ghi chú'}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'thuoc' ? 'Bác sĩ dặn dùng thế nào, mấy ngày…' : ''} />
      </Field>
      <button
        className="btn block"
        disabled={!date}
        onClick={() =>
          onSave({
            id: newId('sk'), childId: child.id, date, kind, title: title.trim() || defaultTitle,
            symptoms: kind === 'om' ? symptoms : [], tempC: kind === 'om' ? tempC : undefined, feverDays: kind === 'om' ? feverDays : undefined,
            note: note.trim() || undefined, checkup: kind === 'kham' ? checkup : undefined,
          })
        }
      >
        Lưu
      </button>
      <Disclaimer />
    </Sheet>
  );
}

function Nutrition({ child }: { child: Child }) {
  const age = calcAge(child.birthDate, todayISO()).totalMonths;
  const band = nutrition.bands.find((b) => age >= b.minMonths && age <= b.maxMonths) ?? nutrition.bands[nutrition.bands.length - 1];
  return (
    <>
      <div className="card">
        <h2>Dinh dưỡng cho bé {band.label}</h2>
        <p><b>Số bữa:</b> {band.meals}</p>
      </div>
      <div className="card">
        <h2>Nhóm thực phẩm mỗi ngày</h2>
        <ul className="list">
          {band.groups.map((g) => (
            <li key={g.name}>
              <b>{g.name}</b> – {g.examples}
              <div className="muted small">{g.note}</div>
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h2>Mẹo cho bữa ăn</h2>
        <ul className="steps">{band.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        <h3 className="mt">Nên tránh</h3>
        <ul className="steps">{band.avoid.map((t) => <li key={t}>{t}</li>)}</ul>
        <Disclaimer text={nutrition.loiNhac} />
      </div>
    </>
  );
}
