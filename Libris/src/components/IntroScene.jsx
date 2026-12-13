import { useEffect, useRef, useState } from 'react'
import LibrisMark from './LibrisMark'

const DURATION = 4200

// Deterministic pseudo-random so the shelf looks the same on every visit.
function seeded(i, n) {
  const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const SPINES = Array.from({ length: 30 }, (_, i) => {
  const side = i % 2 === 0 ? -1 : 1
  return {
    id: i,
    x: side * (120 + seeded(i, 1) * 360),
    y: (seeded(i, 2) - 0.5) * 300,
    z: -2600 + i * 62 + seeded(i, 3) * 40,
    rot: side * (16 + seeded(i, 4) * 30),
    w: 22 + seeded(i, 5) * 30,
    h: 150 + seeded(i, 6) * 150,
    hue: 24 + seeded(i, 7) * 24,
  }
})

export default function IntroScene({ onDone }) {
  const rootRef = useRef(null)
  const finishRef = useRef(() => {})
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    const root = rootRef.current
    const finished = { current: false }
    let raf = 0
    let last = performance.now()
    let progress = 0
    let pausedUntil = 0
    let touchY = null

    document.body.classList.add('intro-lock')

    const finish = () => {
      if (finished.current) return
      finished.current = true
      cancelAnimationFrame(raf)
      setLeaving(true)
      window.setTimeout(onDone, 480)
    }
    finishRef.current = finish

    const apply = () => {
      root.style.setProperty('--p', progress.toFixed(4))
    }

    const tick = (now) => {
      const dt = Math.min(now - last, 80)
      last = now
      // The auto-play pauses briefly after any scroll so the reader can rewind.
      if (now >= pausedUntil) progress = Math.min(1, progress + dt / DURATION)
      apply()
      if (progress >= 1) {
        finish()
        return
      }
      raf = requestAnimationFrame(tick)
    }

    // Scrolling moves the camera both ways; it also holds the auto-play back.
    const scrollBy = (amount) => {
      progress = Math.min(1, Math.max(0, progress + amount))
      pausedUntil = performance.now() + 1400
      apply()
    }

    const onWheel = (event) => scrollBy(event.deltaY * 0.0009)

    const onKey = (event) => {
      if (event.key === 'Escape') {
        finish()
        return
      }
      if (['ArrowDown', 'PageDown', ' ', 'Enter'].includes(event.key)) {
        event.preventDefault()
        scrollBy(0.09)
      } else if (['ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault()
        scrollBy(-0.09)
      }
    }

    const onTouchStart = (event) => {
      touchY = event.touches[0]?.clientY ?? null
    }

    const onTouchMove = (event) => {
      const y = event.touches[0]?.clientY
      if (y == null || touchY == null) return
      scrollBy((touchY - y) * 0.0016)
      touchY = y
    }

    apply()
    raf = requestAnimationFrame(tick)
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      document.body.classList.remove('intro-lock')
    }
  }, [onDone])

  return (
    <div
      ref={rootRef}
      className={`intro${leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-label="Welcome to Libris"
      style={{ '--p': 0 }}
    >
      <div className="intro-stage" aria-hidden="true">
        {SPINES.map((spine) => (
          <span
            key={spine.id}
            className="intro-spine"
            style={{
              '--x': `${spine.x}px`,
              '--y': `${spine.y}px`,
              '--z': `${spine.z}px`,
              '--rot': `${spine.rot}deg`,
              '--w': `${spine.w}px`,
              '--h': `${spine.h}px`,
              '--hue': spine.hue,
            }}
          />
        ))}
      </div>

      <div className="intro-copy">
        <LibrisMark />
        <h1 className="intro-title">Libris</h1>
        <p className="intro-tagline">A quiet shelf for the stories you want to keep.</p>
        <div className="intro-progress" aria-hidden="true">
          <span />
        </div>
        <p className="intro-hint">Scroll to step inside · scroll up to rewind</p>
      </div>

      <button type="button" className="intro-skip" onClick={() => finishRef.current()}>
        Skip intro
      </button>
    </div>
  )
}
