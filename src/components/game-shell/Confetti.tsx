'use client'

import { useEffect, useRef } from 'react'

const COLORS = ['#ffd966', '#f59e0b', '#fbbf24', '#ff9d7a', '#7cc26a', '#38bdf8', '#f2b8c6', '#a78bfa']

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  decay: number
  gravity: number
  drift: number
  size: number
  color: string
  rot: number
  vr: number
  wobble: number
  wobbleSpeed: number
  petal: boolean
}

/**
 * Canvas confetti burst — procedural, zero external assets, inspired by
 * `catdad/canvas-confetti` physics (dual directional cannons, velocity decay,
 * gravity, drift, 3D tilt wobble).
 * Renders nothing under prefers-reduced-motion (respects the constraint while
 * keeping the win state itself visible via the overlay).
 */
export function Confetti({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!active) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const rect = canvas.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.scale(dpr, dpr)

    const count = 110
    const half = Math.ceil(count / 2)
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const left = i < half
      const deg = (left ? 64 : 116) + (Math.random() - 0.5) * 58
      const rad = (deg * Math.PI) / 180
      const vel = 7 + Math.random() * 8
      return {
        x: left ? w * 0.24 : w * 0.76,
        y: h * 0.4,
        vx: Math.cos(rad) * vel,
        vy: -Math.sin(rad) * vel,
        decay: 0.915 + Math.random() * 0.03,
        gravity: 0.24 + Math.random() * 0.08,
        drift: (Math.random() - 0.5) * 0.16,
        size: Math.random() * 6 + 4,
        color: COLORS[i % COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.26,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.08 + Math.random() * 0.07,
        petal: i % 3 === 0,
      }
    })

    let raf = 0
    const start = performance.now()

    const frame = (now: number) => {
      const elapsed = now - start
      ctx.clearRect(0, 0, w, h)
      let alive = false
      for (const p of particles) {
        p.vx = p.vx * p.decay + p.drift
        p.vy = p.vy * p.decay + p.gravity
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vr
        p.wobble += p.wobbleSpeed
        if (p.y < h + 20) alive = true
        const fade = Math.max(0, 1 - Math.max(0, elapsed - 900) / 1300)
        const scaleY = Math.max(0.25, Math.abs(Math.sin(p.rot)))
        ctx.save()
        ctx.globalAlpha = fade
        ctx.translate(p.x + Math.cos(p.wobble) * 1.4, p.y)
        ctx.rotate(p.rot)
        ctx.scale(1, scaleY)
        ctx.fillStyle = p.color
        if (p.petal && typeof ctx.ellipse === 'function') {
          ctx.beginPath()
          ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.36, 0, 0, Math.PI * 2)
          ctx.fill()
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6)
        }
        ctx.restore()
      }
      if (alive && elapsed < 2200) {
        raf = requestAnimationFrame(frame)
      } else {
        ctx.clearRect(0, 0, w, h)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, w, h)
    }
  }, [active])

  if (!active) return null
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  )
}
