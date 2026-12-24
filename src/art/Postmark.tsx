import { useId } from 'react'

/** A round cancellation mark with wavy killer bars. */
export function Postmark({ top, bottom, lines, waves = true, className }: {
  top: string; bottom: string; lines: string[]; waves?: boolean; className?: string
}) {
  const id = useId()
  const size = top.length > 22 ? 8 : top.length > 15 ? 10 : 12.5
  return (
    <svg viewBox={waves ? '0 0 230 124' : '0 0 124 124'} className={`postmark ${className ?? ''}`} aria-hidden="true">
      <defs>
        <path id={`${id}t`} d="M16 62a46 46 0 0 1 92 0" />
        <path id={`${id}b`} d="M9 62a53 53 0 0 0 106 0" />
        <filter id={`${id}w`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="4" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.6" />
          <feComposite in="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <g fill="none" stroke="currentColor" filter={`url(#${id}w)`}>
        <circle cx="62" cy="62" r="59" strokeWidth="3" />
        <circle cx="62" cy="62" r="38" strokeWidth="2" />
        {waves && [30, 46, 62, 78, 94].map((y) => (
          <path key={y} strokeWidth="3" d={`M${y === 62 ? 124 : y === 30 || y === 94 ? 112 : 120} ${y}q9-9 18 0t18 0 18 0 18 0 18 0 10-5`} />
        ))}
      </g>
      <g fill="currentColor" stroke="none" textAnchor="middle" className="postmark-text">
          <text fontSize={size}><textPath href={`#${id}t`} startOffset="50%">{top.toUpperCase()}</textPath></text>
          <text fontSize="10"><textPath href={`#${id}b`} startOffset="50%">{bottom.toUpperCase()}</textPath></text>
          {lines.map((line, i) => (
            <text key={i} x="62" y={62 + (i - (lines.length - 1) / 2) * 16 + 5} fontSize={line.length > 7 ? 11 : 15}>{line}</text>
          ))}
      </g>
    </svg>
  )
}
