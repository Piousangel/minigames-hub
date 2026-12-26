'use client'

import { useEffect, useRef } from 'react'

/**
 * Lightweight zero-dependency celebration burst inspired by `catdad/canvas-confetti`
 * physics (directional cannons, spread, initial velocity, per-tick decay, gravity,
 * horizontal drift, 3D tilt/wobble, and `prefers-reduced-motion` safety).
 *
 * - Renders an `aria-hidden="true"` non-interactive `<canvas>` overlay (zero layout
 *   impact, zero textContent impact on DOM snapshots).
 * - Under `prefers-reduced-motion: reduce`, skips animation completely (0 rAF frames).
 */

const GARDEN_COLORS = ['#ffd966', '#ff9d7a', '#7cc26a', '#8fd3ff', '#f2b8c6', '#fbbf24'] as const

interface BurstParticle {
  x: number
  y: number
  vx: number
  vy: number
  decay: number
  gravity: number
  drift: number
  wobble: number
  wobbleSpeed: number
  tiltAngle: number
  tiltSpeed: number
  size: number
  color: string
  petal: boolean
  tick: number
  totalTicks: number
}

function createBurstParticles(w: number, h: number, count: number): BurstParticle[] {
  const half = Math.ceil(count / 2)
  const out: BurstParticle[] = []
  // Dual side-angled cannons (left 62° and right 118°) for immediate <300ms celebratory fan.
  for (let i = 0; i < count; i++) {
    const leftCannon = i < half
    const baseAngleDeg = leftCannon ? 62 : 118
    const spreadDeg = 54
    const rad = ((baseAngleDeg + (Math.random() - 0.5) * spreadDeg) * Math.PI) / 180
    const velocity = 6.5 + Math.random() * 6.5
    out.push({
      x: leftCannon ? w * 0.18 : w * 0.82,
      y: h * 0.42,
      vx: Math.cos(rad) * velocity,
      vy: -Math.sin(rad) * velocity,
      decay: 0.91 + Math.random() * 0.03,
      gravity: 0.24 + Math.random() * 0.08,
      drift: (Math.random() - 0.5) * 0.18,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.08 + Math.random() * 0.07,
      tiltAngle: Math.random() * Math.PI * 2,
      tiltSpeed: (Math.random() - 0.5) * 0.22,
      size: 4.5 + Math.random() * 4.5,
      color: GARDEN_COLORS[i % GARDEN_COLORS.length],
      petal: i % 3 === 0,
      tick: 0,
      totalTicks: 84 + Math.floor(Math.random() * 32),
    })
  }
  return out
}

export function CelebrationBurst({
  active,
  count = 56,
  className = 'pointer-events-none absolute inset-0 z-20 h-full w-full',
}: {
  active: boolean
  count?: number
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!active) return
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const w = Math.max(rect.width, 240)
    const h = Math.max(rect.height, 200)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const particles = createBurstParticles(w, h, count)
    let raf = 0

    const step = () => {
      ctx.clearRect(0, 0, w, h)
      let alive = 0
      for (const p of particles) {
        p.tick += 1
        if (p.tick >= p.totalTicks) continue
        alive += 1
        p.vx = p.vx * p.decay + p.drift
        p.vy = p.vy * p.decay + p.gravity
        p.x += p.vx
        p.y += p.vy
        p.wobble += p.wobbleSpeed
        p.tiltAngle += p.tiltSpeed

        const progress = p.tick / p.totalTicks
        const alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1
        const wobbleX = Math.cos(p.wobble) * 1.4
        const scaleY = Math.max(0.25, Math.abs(Math.sin(p.tiltAngle)))

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x + wobbleX, p.y)
        ctx.rotate(p.tiltAngle)
        ctx.scale(1, scaleY)
        ctx.fillStyle = p.color
        if (p.petal && typeof ctx.ellipse === 'function') {
          ctx.beginPath()
          ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.38, 0, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64)
        }
        ctx.restore()
      }

      if (alive > 0) {
        raf = requestAnimationFrame(step)
      } else {
        ctx.clearRect(0, 0, w, h)
      }
    }

    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, w, h)
    }
  }, [active, count])

  if (!active) return null
  return <canvas ref={canvasRef} aria-hidden="true" data-testid="celebration-burst" className={className} />
}
