// Biểu đồ tăng trưởng theo chuẩn WHO: vùng −2SD…+2SD, đường trung vị và các lần đo của bé.
import type { Measurement } from '../types';
import { calcAge } from '../engine/age';
import { bmiOf, lmsAt, valueAtZ, type Indicator, type LmsRow } from '../engine/who';

const W = 360;
const H = 270;
const PAD = { l: 40, r: 34, t: 12, b: 30 };

function valueOf(m: Measurement, indicator: Indicator): number | null {
  if (indicator === 'chieuCao') return m.heightCm ?? null;
  if (indicator === 'canNang') return m.weightKg ?? null;
  return m.heightCm && m.weightKg ? bmiOf(m.heightCm, m.weightKg) : null;
}

function niceStep(range: number, target: number): number {
  const raw = range / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

export function GrowthChart({ rows, indicator, birthDate, measurements, color, unit }: {
  rows: LmsRow[];
  indicator: Indicator;
  birthDate: string;
  measurements: Measurement[];
  color: string;
  unit: string;
}) {
  const points = measurements
    .map((m) => ({ age: calcAge(birthDate, m.date).decimalMonths, v: valueOf(m, indicator) }))
    .filter((p): p is { age: number; v: number } => p.v !== null)
    .sort((a, b) => a.age - b.age);
  const tableMin = rows[0][0];
  const tableMax = rows[rows.length - 1][0];
  const ages = points.length ? points.map((p) => p.age) : [36];
  let x0 = Math.max(tableMin, Math.floor((Math.min(...ages) - 12) / 12) * 12);
  let x1 = Math.min(tableMax, Math.ceil((Math.max(...ages) + 12) / 12) * 12);
  if (x1 - x0 < 36) x0 = Math.max(tableMin, x1 - 36);
  if (x1 - x0 < 36) x1 = Math.min(tableMax, x0 + 36);

  const curve = (z: number) => {
    const out: { a: number; v: number }[] = [];
    for (let a = x0; a <= x1 + 1e-9; a += 1) {
      const lms = lmsAt(rows, Math.min(a, tableMax));
      if (lms) out.push({ a, v: valueAtZ(lms, z) });
    }
    return out;
  };
  const lo = curve(-2);
  const mid = curve(0);
  const hi = curve(2);
  if (mid.length < 2) return <p className="muted">Ngoài phạm vi bảng WHO.</p>;

  const allV = [...lo.map((p) => p.v), ...hi.map((p) => p.v), ...points.map((p) => p.v)];
  const span = Math.max(...allV) - Math.min(...allV);
  const y0 = Math.min(...allV) - span * 0.08;
  const y1 = Math.max(...allV) + span * 0.08;
  const sx = (a: number) => PAD.l + ((a - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (v: number) => H - PAD.b - ((v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const path = (pts: { a: number; v: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.a).toFixed(1)},${sy(p.v).toFixed(1)}`).join(' ');
  const band = `${path(hi)} ${[...lo].reverse().map((p) => `L${sx(p.a).toFixed(1)},${sy(p.v).toFixed(1)}`).join(' ')} Z`;

  const yStep = niceStep(y1 - y0, 5);
  const yTicks: number[] = [];
  for (let v = Math.ceil(y0 / yStep) * yStep; v <= y1; v += yStep) yTicks.push(Math.round(v * 100) / 100);
  const xStep = x1 - x0 > 72 ? 24 : 12;
  const xTicks: number[] = [];
  for (let a = Math.ceil(x0 / 12) * 12; a <= x1; a += xStep) xTicks.push(a);
  const last = (pts: { a: number; v: number }[]) => pts[pts.length - 1];

  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Biểu đồ tăng trưởng theo chuẩn WHO">
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={sy(v)} y2={sy(v)} stroke="#ece6da" strokeWidth="1" />
            <text x={PAD.l - 6} y={sy(v) + 4} fontSize="11" textAnchor="end" fill="#6b6862">{String(v).replace('.', ',')}</text>
          </g>
        ))}
        {xTicks.map((a) => (
          <g key={a}>
            <line x1={sx(a)} x2={sx(a)} y1={PAD.t} y2={H - PAD.b} stroke="#f1ece2" strokeWidth="1" />
            <text x={sx(a)} y={H - PAD.b + 16} fontSize="11" textAnchor="middle" fill="#6b6862">{a / 12} tuổi</text>
          </g>
        ))}
        <path d={band} fill="#2f7d6d" opacity="0.13" />
        <path d={path(hi)} fill="none" stroke="#2f7d6d" strokeWidth="1.2" opacity="0.7" />
        <path d={path(lo)} fill="none" stroke="#2f7d6d" strokeWidth="1.2" opacity="0.7" />
        <path d={path(mid)} fill="none" stroke="#2f7d6d" strokeWidth="2.2" strokeDasharray="6 4" />
        <text x={W - PAD.r + 3} y={sy(last(hi).v) + 4} fontSize="10" fill="#1f5d50">+2SD</text>
        <text x={W - PAD.r + 3} y={sy(last(mid).v) + 4} fontSize="10" fill="#1f5d50">TB</text>
        <text x={W - PAD.r + 3} y={sy(last(lo).v) + 4} fontSize="10" fill="#1f5d50">−2SD</text>
        {points.length > 1 && (
          <path d={points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.age).toFixed(1)},${sy(p.v).toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.5" />
        )}
        {points.map((p, i) => (
          <circle key={i} cx={sx(p.age)} cy={sy(p.v)} r={i === points.length - 1 ? 5.5 : 4} fill={color} stroke="#fff" strokeWidth="1.5" />
        ))}
        <text x={PAD.l} y={PAD.t + 2} fontSize="10" fill="#6b6862">{unit}</text>
      </svg>
      <figcaption className="legend">
        <span><i style={{ background: color }} />Số đo của con</span>
        <span><i style={{ background: '#2f7d6d' }} />Trung vị WHO (TB)</span>
        <span><i style={{ background: '#2f7d6d', opacity: 0.25, height: 10 }} />Vùng −2SD đến +2SD</span>
      </figcaption>
    </figure>
  );
}
