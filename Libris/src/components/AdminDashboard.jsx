import { useEffect, useMemo, useRef, useState } from 'react'
import { deleteNovel, fetchNovels } from '../lib/db'
import { signOut } from '../lib/auth'
import { goAuth } from '../lib/routes'
import { UNCATEGORIZED } from '../lib/categories'
import LibrisMark from './LibrisMark'

function hueFor(value) {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 360
  }
  return hash
}

function initialsFor(title) {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

function formatWords(words) {
  if (!words) return '0 words'
  if (words >= 1000000) return `${(words / 1000000).toFixed(1)}M words`
  if (words >= 1000) return `${Math.round(words / 1000)}k words`
  return `${words} words`
}

function formatRelative(timestamp) {
  if (!timestamp) return ''
  const seconds = Math.round((timestamp - Date.now()) / 1000)
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  const steps = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, secondsInUnit] of steps) {
    if (Math.abs(seconds) >= secondsInUnit) {
      return rtf.format(Math.round(seconds / secondsInUnit), unit)
    }
  }
  return 'just now'
}

export default function AdminDashboard({ onToast }) {
  const [novels, setNovels] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const [orbit, setOrbit] = useState({ radius: 92, size: 46 })

  const navItems = useMemo(() => {
    const items = [
      {
        id: 'library',
        label: 'Back to library',
        glyph: '⌂',
        run: () => goAuth(null),
      },
      {
        id: 'logout',
        label: 'Log out',
        glyph: '⎋',
        run: async () => {
          try {
            await signOut()
          } catch {
            // Clear the local session anyway.
          }
          onToast?.('You are logged out.')
          goAuth(null)
        },
      },
    ]
    const span = items.length > 1 ? 90 / (items.length - 1) : 0
    return items.map((item, index) => ({ ...item, angle: 180 + index * span }))
  }, [onToast])

  useEffect(() => {
    if (!menuOpen) return undefined
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  useEffect(() => {
    const measure = () => {
      const count = Math.max(1, navItems.length - 1)
      const span = Math.PI / 2
      const maxRadius = Math.min(window.innerWidth * 0.44, window.innerHeight * 0.38)
      const idealRadius = Math.max(92, (count * 46 * 1.08) / span)
      const radius = Math.min(idealRadius, maxRadius)
      const size = Math.max(30, Math.min(46, (radius * span) / (count * 1.08)))
      setOrbit({ radius: Math.round(radius), size: Math.round(size) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [navItems.length])

  useEffect(() => {
    let cancelled = false
    fetchNovels()
      .then((list) => {
        if (cancelled) return
        setNovels(list)
      })
      .catch((problem) => {
        if (cancelled) return
        setError(problem?.message || 'Could not load the shelf.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)
    try {
      await deleteNovel(pendingDelete.id)
      setNovels((current) => current.filter((novel) => novel.id !== pendingDelete.id))
      onToast?.(`“${pendingDelete.title}” was removed.`)
      setPendingDelete(null)
    } catch (problem) {
      setError(problem?.message || 'Could not remove that book.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="admin-dashboard">
      <header className="auth-top">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault()
            goAuth(null)
          }}
        >
          <LibrisMark />
          <span className="brand-text">
            <strong>Libris</strong>
            <span className="muted tiny">Administration</span>
          </span>
        </a>
        <button type="button" className="auth-back" onClick={() => goAuth(null)}>
          ← Back to the library
        </button>
      </header>

      <main className="library-main">
        <section className="admin-panel">
          <h1 style={{ marginBottom: '1.5rem' }}>Admin dashboard</h1>

          {loading && <p className="muted">Loading the shelf…</p>}
          {error && <p className="form-error" role="alert">{error}</p>}

          {!loading && novels.length === 0 && (
            <p className="muted">The shelf is empty.</p>
          )}

          {!loading && novels.length > 0 && (
            <div className="shelf">
              {novels.map((novel) => {
                const hue = hueFor(novel.title + novel.author)
                const percent = 0
                return (
                  <article className="card" key={novel.id}>
                    <div className="cover-wrap">
                      <div
                        className="cover"
                        style={{
                          backgroundImage: `linear-gradient(155deg, hsl(${hue} 34% 32%), hsl(${(hue + 48) % 360} 42% 17%))`,
                        }}
                        aria-label={novel.title}
                      >
                        {novel.coverUrl ? (
                          <img src={novel.coverUrl} alt="" className="cover-image" />
                        ) : (
                          <>
                            <span className="cover-initials">{initialsFor(novel.title)}</span>
                            <span className="cover-title">{novel.title}</span>
                            {novel.author && <span className="cover-author">{novel.author}</span>}
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        className="author-cover-btn author-cover-delete"
                        onClick={() => setPendingDelete(novel)}
                        title="Delete book"
                        aria-label="Delete book"
                      >
                        🗑
                      </button>
                    </div>

                    <div className="card-body">
                      <h3>{novel.title}</h3>
                      <div className="card-meta">
                        <span className="badge">{novel.category || UNCATEGORIZED}</span>
                        <span className="muted small">{novel.author || 'Anonymous'}</span>
                      </div>
                      <p className="muted tiny">
                        {novel.chapterCount} chapters · {formatWords(novel.wordCount)}
                      </p>
                      {novel.description && <p className="card-blurb">{novel.description}</p>}

                      <div className="card-foot">
                        <div className="card-progress">
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${percent}%` }} />
                          </div>
                          <span className="muted tiny">
                            Added {formatRelative(novel.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <nav
        className={`nav-orbit${menuOpen ? ' is-open' : ''}`}
        ref={menuRef}
        aria-label="Admin sections"
        style={{ '--orbit-r': `${orbit.radius}px`, '--item-size': `${orbit.size}px` }}
      >
        {navItems.map((item, index) => {
          const radians = (item.angle * Math.PI) / 180
          return (
            <button
              key={item.id}
              type="button"
              className="nav-orbit-item"
              style={{
                '--ox': Math.cos(radians).toFixed(4),
                '--oy': Math.sin(radians).toFixed(4),
                '--in-delay': `${index * 24}ms`,
                '--out-delay': `${(navItems.length - 1 - index) * 16}ms`,
              }}
              title={item.label}
              aria-label={item.label}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false)
                item.run?.()
              }}
            >
              <span className="orbit-glyph" aria-hidden="true">
                {item.glyph}
              </span>
              <span className="orbit-label" aria-hidden="true">
                {item.label}
              </span>
            </button>
          )
        })}

        <button
          type="button"
          className="nav-fab"
          aria-expanded={menuOpen}
          aria-label="Admin sections"
          title="Sections"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="nav-fab-glyph" aria-hidden="true">
            {menuOpen ? '✕' : '☰'}
          </span>
        </button>
      </nav>

      {pendingDelete && (
        <div className="dialog-backdrop" role="dialog" aria-modal="true">
          <div className="dialog-card">
            <h2>Delete “{pendingDelete.title}”?</h2>
            <p className="muted small">This removes the book and its saved reading data.</p>
            <div className="auth-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}