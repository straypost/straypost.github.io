import type { ReactNode } from 'react'

const C = { card: '#fbfcfa', ink: '#14233a', red: '#c62f2d', blue: '#23509a', sky: '#d5e1e6', buff: '#e3b355' }

/** A sheet edge with evenly punched half-circles. */
function perforated(w: number, h: number, across: number, down: number): string {
  const r = 2.6
  const side = (n: number, len: number, dx: number, dy: number) => {
    const step = len / n
    const flat = (step - r * 2) / 2
    return Array.from({ length: n }, () =>
      `l${dx * flat} ${dy * flat}a${r} ${r} 0 0 0 ${dx * r * 2} ${dy * r * 2}l${dx * flat} ${dy * flat}`).join('')
  }
  return `M0 0${side(across, w, 1, 0)}${side(down, h, 0, 1)}${side(across, w, -1, 0)}${side(down, h, 0, -1)}z`
}
const EDGE = perforated(100, 120, 10, 12)

// Each scene fills an 80 x 80 window.
const scenes: Record<string, ReactNode> = {
  Europe: <>
    <rect width="80" height="80" fill={C.sky} /><circle cx="60" cy="18" r="8" fill={C.red} />
    <path d="M0 50q22-16 44-4t36-6v40H0z" fill={C.blue} />
    <path d="M6 80V56l9-9 9 9v24zM42 80V58l10-9 10 9v22z" fill={C.card} /><path d="M24 80V46l5-20 5 20v34z" fill={C.buff} />
    <path d="M4 57l11-11 11 11zM40 59l12-11 12 11zM23 46l6-24 6 24z" fill={C.red} />
    <path d="M12 62h6v7h-6zM49 64h6v7h-6zM27 52h4v6h-4z" fill={C.ink} /></>,
  Africa: <>
    <rect width="80" height="80" fill={C.buff} /><circle cx="40" cy="36" r="19" fill={C.red} />
    <path d="M0 52q20-14 42 0t38-4v32H0z" fill={C.blue} /><path d="M0 64q26-14 50 0t30-2v18H0z" fill={C.ink} />
    <path d="M12 20q4-4 7 0 3-4 7 0M52 12q3-3 6 0 3-3 6 0" fill="none" stroke={C.ink} strokeWidth="1.8" /></>,
  Asia: <>
    <rect width="80" height="80" fill={C.card} /><circle cx="22" cy="20" r="10" fill={C.red} />
    <path d="M18 58 48 12l32 46z" fill={C.blue} /><path d="M39 26 48 12l10 14-5 4-5-4-5 4z" fill={C.card} />
    {[50, 57, 64, 71].map((y, i) => <path key={y} d={`M0 ${y}q20-9 40 0t40 0v30H0z`} fill={[C.buff, C.sky, C.buff, C.ink][i]} />)}</>,
  'North America': <>
    <rect width="80" height="80" fill={C.sky} /><path d="M0 56V34h12l4-6h20l4 8h10v20z" fill={C.red} />
    <path d="M0 44h50M0 50h50" stroke={C.buff} strokeWidth="2" /><path d="M0 56h80v24H0z" fill={C.buff} />
    <path d="M62 70V60H50l7-11h-5l7-11h-4l9-16 9 16h-4l7 11h-5l7 11H66v10z" fill={C.ink} />
    <path d="M36 80q2-14 16-24h4Q46 66 46 80z" fill={C.card} /></>,
  'South America': <>
    <rect width="80" height="80" fill={C.buff} /><path d="M-6 66 20 14l18 34L54 24l32 42z" fill={C.ink} />
    <path d="m13 28 7-14 7 14-4 5-3-4-3 4zM48 33l6-9 7 10-4 4-3-3-2 3z" fill={C.card} />
    <path d="M0 60q20-8 40 0t40 0v20H0z" fill={C.blue} /><path d="M0 70q20-8 40 0t40 0v10H0z" fill={C.red} /></>,
  Oceania: <>
    <rect width="80" height="80" fill={C.sky} /><circle cx="18" cy="18" r="8" fill={C.buff} />
    <path d="M42 50V10q20 14 24 40zM38 50V20Q26 34 22 50z" fill={C.red} /><path d="M18 53h52l-8 10H26z" fill={C.ink} />
    {[60, 67, 74].map((y, i) => <path key={y} d={`M0 ${y}q5-6 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0v24H0z`} fill={[C.blue, C.card, C.blue][i]} />)}</>,
  Antarctica: <>
    <rect width="80" height="80" fill={C.blue} /><path d="M8 54 26 20l12 14 10-8 24 28z" fill={C.card} />
    <path d="M26 20l12 14-6 20H18zM48 26l24 28H50z" fill={C.sky} /><path d="M0 54h80v26H0z" fill={C.ink} />
    <path d="M14 60h50l-14 12H28z" fill={C.blue} /></>,
  mystery: <>
    <rect width="80" height="80" fill={C.red} /><path d="M10 22h60v40H10z" fill={C.card} />
    <path d="M10 22l30 23 30-23" fill="none" stroke={C.ink} strokeWidth="3" strokeLinejoin="round" />
    <path d="M10 62l22-22M70 62 48 40" stroke={C.ink} strokeWidth="3" /></>,
}

/** A stamp. Its face value is the score the card earned. */
export function Stamp({ scene = 'mystery', value, className }: { scene?: string; value?: string; className?: string }) {
  return (
    <svg viewBox="-1 -1 102 122" className={className} aria-hidden="true">
      <path d={EDGE} fill={C.card} />
      <svg x="10" y="10" width="80" height="80">{scenes[scene] ?? scenes.mystery}</svg>
      <text x="90" y="109" textAnchor="end" className="stamp-value">{value ?? '?'}</text>
      <path d="M10 104h22M10 109h14" stroke={C.ink} strokeWidth="2" />
    </svg>
  )
}

/** The marker on the guess map: a stamp with a point that marks the exact spot. */
export const pinSvg = (kind: 'guess' | 'answer') => `
<svg viewBox="0 0 56 74" width="46" height="61" aria-hidden="true">
  <path d="M28 73 20 58h16z" fill="${C.ink}"/>
  ${kind === 'guess'
    ? `<svg x="2" y="0" width="52" height="61" viewBox="-1 -1 102 122"><path d="${EDGE}" fill="${C.card}" stroke="${C.ink}" stroke-width="2.5"/>
       <path d="M12 12h76v96H12z" fill="${C.red}"/><path d="M22 40h56v40H22z" fill="${C.card}"/><path d="m22 40 28 22 28-22" fill="none" stroke="${C.ink}" stroke-width="5"/></svg>`
    : `<circle cx="28" cy="32" r="26" fill="${C.card}" stroke="${C.ink}" stroke-width="3"/><circle cx="28" cy="32" r="17" fill="none" stroke="${C.blue}" stroke-width="3"/><path d="m19 32 7 7 12-14" fill="none" stroke="${C.blue}" stroke-width="4.5"/>`}
</svg>`
