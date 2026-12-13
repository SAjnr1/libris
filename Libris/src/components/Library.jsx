import { useEffect, useMemo, useRef, useState } from 'react'
import { displayName } from '../lib/auth'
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

function NovelCard({ novel, progress, bookmarked, onOpen, onDelete, onToggleBookmark, cloud, user }) {
  const canDelete = !cloud || (user && novel.ownerId && novel.ownerId === user.id)
  const hue = hueFor(novel.title + novel.author)
  const percent = Math.round((progress?.percent ?? 0) * 100)

  return (
    <article className="card">
      <div className="cover-wrap">
        <button
          type="button"
          className="cover"
          onClick={() => onOpen(novel.id)}
          style={{
            backgroundImage: `linear-gradient(155deg, hsl(${hue} 34% 32%), hsl(${(hue + 48) % 360} 42% 17%))`,
          }}
          aria-label={`Read ${novel.title}`}
        >
          <span className="cover-initials">{initialsFor(novel.title)}</span>
          <span className="cover-meta">
            <span className="cover-title">{novel.title}</span>
            {novel.author && <span className="cover-author">{novel.author}</span>}
          </span>
          <span className="cover-cta">{percent > 0 ? 'Continue' : 'Read'}</span>
        </button>
        {user && (
          <button
            type="button"
            className={`bookmark-btn${bookmarked ? ' is-active' : ''}`}
            onClick={() => onToggleBookmark(novel.id)}
            aria-pressed={bookmarked}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this novel'}
          >
            {bookmarked ? '★' : '☆'}
          </button>
        )}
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
              {percent > 0 ? `${percent}% read` : `Added ${formatRelative(novel.createdAt)}`}
            </span>
          </div>
          {canDelete && (
            <button
              type="button"
              className="icon-btn danger"
              title="Remove from library"
              onClick={() => onDelete(novel)}
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function Library({
  novels,
  progressMap,
  bookmarks,
  cloud = false,
  user = null,
  onToggleBookmark,
  onOpen,
  onDelete,
  onUploadClick,
  onFiles,
  onOpenSettings,
  onOpenAuth,
}) {
  const [section, setSection] = useState('all')
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const [menuOpen, setMenuOpen] = useState(false)
  const [categoryPanelOpen, setCategoryPanelOpen] = useState(false)
  const categoryPanelRef = useRef(null)
  const dragDepth = useRef(0)
  const menuRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks])

  // Close the sections menu on an outside click or Escape.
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

  // Close the category panel on an outside click or Escape.
  useEffect(() => {
    if (!categoryPanelOpen) return undefined
    const onPointerDown = (event) => {
      if (categoryPanelRef.current && !categoryPanelRef.current.contains(event.target))
        setCategoryPanelOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setCategoryPanelOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [categoryPanelOpen])

  const categories = useMemo(() => {
    const counts = new Map()
    for (const novel of novels) {
      const name = novel.category || UNCATEGORIZED
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => {
      if (a[0] === UNCATEGORIZED) return 1
      if (b[0] === UNCATEGORIZED) return -1
      return b[1] - a[1] || a[0].localeCompare(b[0])
    })
  }, [novels])

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase()

    const filtered = novels.filter((novel) => {
      if (section === 'bookmarks' && !bookmarkSet.has(novel.id)) return false
      if (category !== 'all' && (novel.category || UNCATEGORIZED) !== category) return false
      if (!term) return true
      return [novel.title, novel.author, novel.description, novel.category]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(term))
    })

    const sorted = [...filtered]
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title))
    else if (sort === 'author')
      sorted.sort((a, b) => (a.author || '~').localeCompare(b.author || '~'))
    else sorted.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    return sorted
  }, [novels, bookmarkSet, section, category, query, sort])

  const emptyShelf = novels.length === 0
  const activeLabel =
    section === 'bookmarks' ? 'Bookmarks' : category !== 'all' ? category : 'Home'
  const activeCount =
    section === 'bookmarks'
      ? bookmarks.length
      : category !== 'all'
        ? (categories.find(([name]) => name === category)?.[1] ?? 0)
        : novels.length

  // Items that fan out of the round menu button, ordered left → up.
  const navItems = useMemo(() => {
    const items = [
      {
        id: 'home',
        label: 'Home',
        glyph: '⌂',
        count: novels.length,
        active: section === 'all' && category === 'all',
        run: () => {
          setSection('all')
          setCategory('all')
        },
      },
      {
        id: 'bookmarks',
        label: 'Bookmarks',
        glyph: '★',
        count: bookmarks.length,
        active: section === 'bookmarks',
        run: () => {
          setSection('bookmarks')
          setCategory('all')
        },
      },
      {
        id: 'categories',
        label: 'Categories',
        glyph: '🏷',
        count: categories.length,
        active: section === 'all' && category !== 'all',
        run: () => {
          setMenuOpen(false)
          setCategoryPanelOpen((open) => !open)
        },
      },
      {
        id: 'upload',
        label: 'Upload novel',
        glyph: '＋',
        active: false,
        run: onUploadClick,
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
  }, [categories, novels.length, bookmarks.length, section, category, onUploadClick, onOpenSettings])

  // Size the fan so its circles never collide, shrinking them on short screens.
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

  return (
    <div
      className={`library${dragging ? ' is-dragging' : ''}`}
      onDragEnter={(event) => {
        event.preventDefault()
        dragDepth.current += 1
        if (event.dataTransfer.types.includes('Files')) setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        dragDepth.current -= 1
        if (dragDepth.current <= 0) {
          dragDepth.current = 0
          setDragging(false)
        }
      }}
      onDrop={(event) => {
        event.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        const files = Array.from(event.dataTransfer.files || [])
        if (files.length) onFiles(files)
      }}
    >
      <header className="site-header">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <LibrisMark />
          <span className="brand-text">
            <strong>Libris</strong>
            <span className="muted tiny">A shared shelf of novels</span>
          </span>
        </a>

        <div className="header-actions">
          <label className="search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles or authors"
              aria-label="Search the library"
            />
          </label>

          <button
            type="button"
            className={`account-btn${user ? ' is-signed-in' : ''}`}
            onClick={onOpenAuth}
            title={user ? `Signed in as ${user.email}` : 'Log in or create an account'}
          >
            {user ? (
              <>
                <span className="account-avatar" aria-hidden="true">
                  {displayName(user).trim().slice(0, 1).toUpperCase() || '☺'}
                </span>
                <span className="account-name">{displayName(user)}</span>
              </>
            ) : (
              'Log in'
            )}
          </button>
        </div>
      </header>

      <main className="library-main">
        {emptyShelf ? (
          <section className="empty-state">
            <div className="empty-illustration" aria-hidden="true">
              ▤
            </div>
            <h1>The shelf is empty</h1>
            <p className="muted">
              Upload a novel as text, Markdown, PDF or Word. Chapters are detected automatically and
              everyone can read it right here, with saved progress and a comfortable reader.
            </p>
            <div className="empty-actions">
              <button type="button" className="btn primary" onClick={onUploadClick}>
                Upload your first novel
              </button>
            </div>
            <p className="muted tiny">
              You can also drag a .txt, .md, .pdf or .docx file anywhere onto this page.
            </p>
          </section>
        ) : (
          <>
            <div className="library-toolbar">
              <p className="muted small">
                {visible.length} {visible.length === 1 ? 'novel' : 'novels'}
                {query ? ` matching “${query}”` : ''}
              </p>
              <label className="sort">
                <span className="muted small">Sort</span>
                <select value={sort} onChange={(event) => setSort(event.target.value)}>
                  <option value="recent">Recently added</option>
                  <option value="title">Title</option>
                  <option value="author">Author</option>
                </select>
              </label>
            </div>

            {section === 'bookmarks' && bookmarks.length === 0 ? (
              <div className="empty-inline">
                <span className="empty-inline-icon" aria-hidden="true">
                  ☆
                </span>
                <h2>No bookmarks yet</h2>
                <p className="muted">
                  Tap the star on any cover to keep a novel in this section for later.
                </p>
              </div>
            ) : visible.length === 0 ? (
              <p className="no-results">No novels match those filters.</p>
            ) : (
              <div className="shelf">
                {visible.map((novel) => (
                  <NovelCard
                    key={novel.id}
                    novel={novel}
                    progress={progressMap[novel.id]}
                    bookmarked={bookmarkSet.has(novel.id)}
                    onOpen={onOpen}
                    onDelete={onDelete}
                    onToggleBookmark={onToggleBookmark}
                    cloud={cloud}
                    user={user}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {dragging && (
        <div className="drop-overlay">
          <div className="drop-overlay-inner">
            <strong>Drop your novel to publish it</strong>
            <span className="muted">.txt, .md, .pdf and .docx files, up to 20 MB</span>
          </div>
        </div>
      )}

      <footer className="site-footer">
        <span className="muted tiny">
          {cloud
            ? 'Novels, bookmarks and reading progress are saved to the shared shelf.'
            : 'Novels are stored in this browser. Use “Share link” in the reader to send one to someone else.'}
        </span>
      </footer>

      <nav
        className={`nav-orbit${menuOpen ? ' is-open' : ''}`}
        ref={menuRef}
        aria-label="Shelf sections"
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
              aria-label={
                item.count === undefined ? item.label : `${item.label} (${item.count})`
              }
              aria-current={item.active ? 'page' : undefined}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => {
                setMenuOpen(false)
                item.run()
              }}
            >
              <span className="orbit-glyph" aria-hidden="true">
                {item.glyph}
              </span>
              {item.count !== undefined && (
                <span className="orbit-count" aria-hidden="true">
                  {item.count}
                </span>
              )}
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
          aria-label={`Shelf sections${activeCount ? `, ${activeLabel}` : ''}`}
          title={`Sections: ${activeLabel}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="nav-fab-glyph" aria-hidden="true">
            {menuOpen ? '✕' : '☰'}
          </span>
          <span className="nav-fab-badge" aria-hidden="true">
            {activeCount}
          </span>
        </button>
      </nav>

      {categoryPanelOpen && (
        <div className="category-panel" ref={categoryPanelRef}>
          <div className="category-panel-head">
            <strong>Categories</strong>
            <button
              type="button"
              className="category-panel-close"
              onClick={() => setCategoryPanelOpen(false)}
              aria-label="Close categories"
            >
              ✕
            </button>
          </div>
          <div className="category-panel-list">
            {categories.length === 0 && (
              <span className="muted tiny">No categories yet.</span>
            )}
            {categories.map(([name, count]) => {
              const active = section === 'all' && category === name
              return (
                <button
                  key={name}
                  type="button"
                  className={`category-panel-item${active ? ' is-active' : ''}`}
                  onClick={() => {
                    setSection('all')
                    setCategory(active ? 'all' : name)
                    setCategoryPanelOpen(false)
                  }}
                >
                  <span>{name}</span>
                  <span className="orbit-count" aria-hidden="true">
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
