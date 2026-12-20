import { INK, LEAF, PAPER } from './theme'

export function FlowerIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="20" cy="11" rx="6" ry="8" fill="#f2a7b5" stroke={INK} strokeWidth="2.2" transform={`rotate(${a} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="5" fill="#f6c445" stroke={INK} strokeWidth="2.2" />
    </svg>
  )
}

export function LeafIcon({ wilted, size = 26, className }: { wilted?: boolean; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d={wilted ? 'M5 20c1-8 6-12 14-13-1 7-5 12-14 13z' : 'M4 20C5 11 10 5 20 4c0 9-6 15-16 16z'}
        fill={wilted ? '#c98a4b' : LEAF}
        stroke={INK}
        strokeWidth="1.8"
        strokeLinejoin="round"
        transform={wilted ? 'rotate(18 12 12)' : undefined}
      />
      <path d={wilted ? 'M6 19c4-4 7-7 11-10' : 'M5 19c4-5 8-9 13-13'} fill="none" stroke={wilted ? '#8a5a3a' : '#4f8a3c'} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

export function DropIcon() {
  return (
    <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true">
      <path d="M6 1C4 5 1 8 1 11a5 5 0 0 0 10 0c0-3-3-6-5-10z" fill="#8fd0f0" stroke={PAPER} strokeWidth="1.4" />
    </svg>
  )
}

export function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 8h3l4-3v10l-4-3H3z" fill={INK} />
      {muted ? <path d="M13 7l5 6M18 7l-5 6" stroke={INK} strokeWidth="2" strokeLinecap="round" /> : <path d="M13 7c1.5 1.5 1.5 4.5 0 6M15.5 5c3 3 3 7 0 10" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
    </svg>
  )
}

