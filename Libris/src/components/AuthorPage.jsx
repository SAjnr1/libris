import { useEffect, useMemo, useRef, useState } from 'react'
import { displayName } from '../lib/auth'
import { goAuth } from '../lib/routes'
import { UNCATEGORIZED } from '../lib/categories'
import LibraMark from './LibraMark'

function hueFor(value) {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 360
  }
  return hash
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

export default function AuthorPage({ user, novels, cloud, onAdd, onEdit, onDelete, onBack, onSignOut, onOpenSettings }) {
  const mine = useMemo(() => {
    if (!cloud) return novels
    if (!user) return []
    return novels.filter((novel) => !novel.ownerId || novel.ownerId === user.id)
  }, [novels, cloud, user])

  const navItems = useMemo(() => {
    const items = [
      {
        id: 'library',
        label: 'Back to library',
        glyph: '⌂',
        active: false,
        run: onBack,
      },
      {
        id: 'add',
        label: 'Add a novel',
        glyph: '＋',
        active: false,
        run: onAdd,
      },
      {
        id: 'settings',
        label: 'Appearance settings',
        glyph: '⚙',
        active: false,
        run: onOpenSettings,
      },
    ]
    const span = items.length > 1 ? 90 / (items.length - 1) : 0
    return items.map((item, index) => ({ ...item, angle: 180 + index * span }))
  }, [onBack, onAdd, onOpenSettings])

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const [orbit, setOrbit] = useState({ radius: 92, size: 46 })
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

  // Close the menu on an outside click or Escape.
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

  if (!user) {
    return (
      <div className="author-page">
        <header className="site-header">
          <div className="brand">
            <strong>Libra</strong>
            <span className="muted tiny">Author studio</span>
          </div>
        </header>
        <main className="library-main">
          <section className="empty-state">
            <h1>Log in to continue</h1>
            <p className="muted">You need an account to manage your novels.</p>
            <div className="empty-actions">
              <button type="button" className="btn primary" onClick={() => goAuth('author-login')}>
                Log in as author
              </button>
            </div>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div className="author-page">
      <header className="site-header">
        <div className="brand">
          <LibraMark />
          <span className="brand-text">
            <strong>Libra</strong>
            <span className="muted tiny">Author studio</span>
          </span>
        </div>
        <div className="header-actions">
          <button type="button" className="btn ghost" onClick={() => goAuth('author-account')}>
            Account
          </button>
          <button type="button" className="btn ghost" onClick={onBack}>
            ← Back to library
          </button>
          <button type="button" className="btn primary" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </header>

      <main className="library-main">
        <section className="author-hero">
          <div>
            <p className="auth-eyebrow">Author studio</p>
            <h1>Your novels</h1>
            <p className="muted">
              Signed in as {displayName(user)}. Add a new book, edit one you have published, or remove
              one from the shelf.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={onAdd}>
            ＋ Add a novel
          </button>
        </section>

        {mine.length === 0 ? (
          <section className="empty-state">
            <div className="empty-illustration" aria-hidden="true">
              ✍
            </div>
            <h1>No novels yet</h1>
            <p className="muted">
              You have not published anything. Add your first novel to put it on the shared shelf.
            </p>
            <div className="empty-actions">
              <button type="button" className="btn primary" onClick={onAdd}>
                Add your first novel
              </button>
            </div>
          </section>
        ) : (
          <div className="shelf">
            {mine.map((novel) => {
              const hue = hueFor(novel.title + novel.author)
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
                          <span className="cover-initials">{novel.title.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
                          <span className="cover-title">{novel.title}</span>
                          {novel.author && <span className="cover-author">{novel.author}</span>}
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      className="author-cover-btn author-cover-edit"
                      onClick={() => onEdit(novel)}
                      title="Edit novel"
                      aria-label="Edit novel"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="author-cover-btn author-cover-delete"
                      onClick={() => onDelete(novel)}
                      title="Delete novel"
                      aria-label="Delete novel"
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
                    <p className="muted tiny">Added {formatRelative(novel.createdAt)}</p>
                  </div>
                </article>
              )
            })}
          </div>
                )}
      </main>

      <nav
        className={`nav-orbit${menuOpen ? ' is-open' : ''}`}
        ref={menuRef}
        aria-label="Author sections"
        style={{ '--orbit-r': `${orbit.radius}px`, '--item-size': `${orbit.size}px` }}
      >
        {navItems.map((item, index) => {
          const radians = (item.angle * Math.PI) / 180
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-orbit-item${item.active ? ' is-active' : ''}`}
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
          aria-label="Author sections"
          title="Sections"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="nav-fab-glyph" aria-hidden="true">
            {menuOpen ? '✕' : '☰'}
          </span>
        </button>
      </nav>
    </div>
  )
}
