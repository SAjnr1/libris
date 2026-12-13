import { useEffect, useMemo, useRef, useState } from 'react'
import { parseNovel } from '../lib/parse'
import { loadAccount, loadReaderSettings, loadSiteSettings, saveReaderSettings, uid } from '../lib/storage'
import {
  createNovelMark,
  fetchNovelMarks,
  fetchPreferences,
  removeNovelMark,
  saveNovelMarkNote,
  savePreferences,
  usingCloud,
} from '../lib/store'

const THEMES = [
  { id: 'paper', label: 'Paper' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'night', label: 'Night' },
]

function RichText({ text }) {
  const nodes = []
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g
  let cursor = 0
  let match = pattern.exec(text)

  while (match) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index))
    const token = match[0]
    const key = `${match.index}-${token.length}`
    if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>)
    }
    cursor = match.index + token.length
    match = pattern.exec(text)
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

export default function Reader({
  user,
  novel,
  progress,
  onProgress,
  onClose,
  onShare,
  onToggleBookmark,
  bookmarked,
  onToast,
}) {
  const { chapters } = useMemo(() => parseNovel(novel.text), [novel.text])
  const [index, setIndex] = useState(() =>
    Math.min(progress?.chapter ?? 0, Math.max(chapters.length - 1, 0)),
  )
  const [settings, setSettings] = useState(loadReaderSettings)
  const [panel, setPanel] = useState(null)

  useEffect(() => {
    if (!(usingCloud && loadAccount())) return undefined
    let cancelled = false
    fetchPreferences()
      .then(({ readerSettings }) => {
        if (cancelled || !readerSettings) return
        setSettings((prev) => ({ ...prev, ...readerSettings }))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  const [marks, setMarks] = useState([])
  const firstRun = useRef(true)
  const lastSave = useRef(0)
  const pendingScroll = useRef(null)
  const noteQueue = useRef(new Map())
  const noteTimers = useRef(new Map())
  const discardedMarks = useRef(new Set())

  const chapter = chapters[index]
  const fractionInChapter = progress?.chapter === index ? (progress.fraction ?? 0) : 0
  const percent = Math.round(
    (chapters.length ? (index + fractionInChapter) / chapters.length : 0) * 100,
  )

  const firstReaderSave = useRef(true)
  useEffect(() => {
    if (firstReaderSave.current) {
      firstReaderSave.current = false
      return
    }
    if (!user && !loadAccount()) return
    saveReaderSettings(settings)
    if (usingCloud && loadAccount()) {
      savePreferences(loadSiteSettings(), settings).catch(() => onToast('Could not save reading settings — try again.'))
    }
  }, [settings, onToast, user])

  // Load this reader's saved spots for the novel (database or this browser).
  useEffect(() => {
    let cancelled = false
    fetchNovelMarks(novel.id)
      .then((saved) => {
        if (!cancelled) setMarks(saved)
      })
      .catch(() => {
        if (!cancelled) onToast('Bookmarks could not be loaded.')
      })
    return () => {
      cancelled = true
    }
  }, [novel.id, onToast])

  // Restore the saved position the first time, then start new chapters at the top.
  useEffect(() => {
    if (pendingScroll.current && pendingScroll.current.chapter === index) {
      const { fraction } = pendingScroll.current
      pendingScroll.current = null
      firstRun.current = false
      requestAnimationFrame(() => scrollToFraction(fraction))
      return
    }
    if (firstRun.current) {
      firstRun.current = false
      requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        if (max > 0 && progress?.fraction) window.scrollTo(0, max * progress.fraction)
      })
      return
    }
    window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  useEffect(() => {
    let frame = 0
    let trailing = 0

    const commit = () => {
      lastSave.current = Date.now()
      const max = document.documentElement.scrollHeight - window.innerHeight
      const fraction = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      const overall = chapters.length ? (index + fraction) / chapters.length : 0
      onProgress({
        chapter: index,
        fraction: overall > 0.999 ? 1 : fraction,
        percent: Math.min(1, overall),
        updatedAt: Date.now(),
      })
    }

    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (Date.now() - lastSave.current >= 400) {
          commit()
          return
        }
        // Save once more after scrolling stops so the final position is never lost.
        clearTimeout(trailing)
        trailing = setTimeout(commit, 400)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
      clearTimeout(trailing)
    }
  }, [index, chapters.length, onProgress])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') setPanel(null)
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
        return
      if (event.key === 'ArrowRight' && index < chapters.length - 1) setIndex(index + 1)
      if (event.key === 'ArrowLeft' && index > 0) setIndex(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, chapters.length])

  function goToChapter(next) {
    setIndex(Math.min(Math.max(next, 0), chapters.length - 1))
    setPanel(null)
  }

  function scrollToFraction(fraction) {
    const max = document.documentElement.scrollHeight - window.innerHeight
    window.scrollTo({ top: Math.max(0, max * fraction), behavior: 'smooth' })
  }

  function sortMarks(list) {
    return [...list].sort((a, b) => a.chapter - b.chapter || a.fraction - b.fraction)
  }

  function addMark() {
    const max = document.documentElement.scrollHeight - window.innerHeight
    const fraction = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
    const mark = {
      id: uid(),
      chapter: index,
      chapterTitle: chapter.title,
      fraction,
      note: '',
      createdAt: Date.now(),
    }

    setMarks((current) => sortMarks([...current, { ...mark, pending: true }]))
    createNovelMark(novel.id, mark)
      .then((stored) => {
        // The mark was removed before the database answered: drop the saved row.
        if (discardedMarks.current.delete(mark.id)) {
          removeNovelMark(novel.id, stored.id).catch(() => {})
          return
        }
        // A note typed before the database answered now belongs to the stored id.
        const pendingNote = noteQueue.current.get(mark.id)
        if (pendingNote !== undefined) {
          noteQueue.current.delete(mark.id)
          noteQueue.current.set(stored.id, pendingNote)
          clearTimeout(noteTimers.current.get(mark.id))
          noteTimers.current.delete(mark.id)
          noteTimers.current.set(stored.id, setTimeout(() => flushNote(stored.id), 600))
        }
        setMarks((current) =>
          sortMarks(current.map((item) => (item.id === mark.id ? stored : item))),
        )
        onToast('Bookmark saved at this spot.')
      })
      .catch(() => {
        setMarks((current) => current.filter((item) => item.id !== mark.id))
        onToast('Could not save this bookmark — try again.')
      })
  }

  function removeMark(id) {
    const previous = marks
    const target = marks.find((mark) => mark.id === id)
    setMarks((current) => current.filter((mark) => mark.id !== id))

    // A mark still waiting for the database has no id to delete yet; its insert
    // handler removes the row once it knows the real id.
    if (target?.pending) {
      discardedMarks.current.add(id)
      return
    }
    removeNovelMark(novel.id, id).catch(() => {
      setMarks(previous)
      onToast('Could not remove this bookmark — try again.')
    })
  }

  function flushNote(id) {
    const pending = noteQueue.current.get(id)
    noteQueue.current.delete(id)
    clearTimeout(noteTimers.current.get(id))
    noteTimers.current.delete(id)
    if (pending === undefined) return
    saveNovelMarkNote(novel.id, id, pending).catch(() =>
      onToast('Could not save that note — try again.'),
    )
  }

  // Update the note locally right away, then write it once typing pauses.
  function updateNote(id, note) {
    setMarks((current) =>
      current.map((mark) => (mark.id === id ? { ...mark, note } : mark)),
    )
    noteQueue.current.set(id, note)
    clearTimeout(noteTimers.current.get(id))
    noteTimers.current.set(id, setTimeout(() => flushNote(id), 600))
  }

  useEffect(() => {
    const queue = noteQueue.current
    const timers = noteTimers.current
    return () => {
      for (const id of [...queue.keys()]) {
        clearTimeout(timers.get(id))
        const note = queue.get(id)
        queue.delete(id)
        if (note !== undefined) saveNovelMarkNote(novel.id, id, note).catch(() => {})
      }
    }
  }, [novel.id])

  function jumpToMark(mark) {
    setPanel(null)
    if (mark.chapter === index) {
      scrollToFraction(mark.fraction)
      return
    }
    pendingScroll.current = { chapter: mark.chapter, fraction: mark.fraction }
    setIndex(mark.chapter)
  }

  return (
    <div
      className="reader"
      data-theme={settings.theme}
      style={{
        '--reader-font-size': `${settings.fontSize}px`,
        '--reader-line-height': settings.lineHeight,
        '--reader-width': `${settings.width}px`,
      }}
    >
      <div className="reader-progress" aria-hidden="true">
        <div style={{ width: `${percent}%` }} />
      </div>

      <header className="reader-bar">
        <button type="button" className="icon-btn" onClick={onClose} title="Back to library">
          ←
        </button>
        <div className="reader-heading">
          <strong>{novel.title}</strong>
          <span className="reader-chapter-label">{chapter.title}</span>
        </div>
        <div className="reader-tools">
          {user && (
            <button
              type="button"
              className={`icon-btn${bookmarked ? ' is-bookmarked' : ''}`}
              onClick={onToggleBookmark}
              aria-pressed={bookmarked}
              title={bookmarked ? 'Remove bookmark' : 'Bookmark this novel'}
            >
              {bookmarked ? '★' : '☆'}
            </button>
          )}
          <button
            type="button"
            className={`icon-btn${marks.length ? ' has-marks' : ''}`}
            onClick={() => setPanel(panel === 'marks' ? null : 'marks')}
            title={`Bookmarks in this novel${marks.length ? ` (${marks.length})` : ''}`}
          >
            ⚑
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={async () => {
              const message = await onShare(novel)
              if (message) onToast(message)
            }}
            title="Copy a share link"
          >
            ⇱
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setPanel(panel === 'contents' ? null : 'contents')}
            title="Chapters"
          >
            ☰
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
            title="Reading settings"
          >
            Aa
          </button>
        </div>
      </header>

      {panel === 'contents' && (
        <div className="reader-panel" role="dialog" aria-label="Chapters">
          <p className="panel-title">Chapters</p>
          <ol className="chapter-list">
            {chapters.map((item, chapterIndex) => (
              <li key={`${item.title}-${chapterIndex}`}>
                <button
                  type="button"
                  className={chapterIndex === index ? 'is-current' : ''}
                  onClick={() => goToChapter(chapterIndex)}
                >
                  <span className="chapter-number">{chapterIndex + 1}</span>
                  <span>{item.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {panel === 'marks' && (
        <div className="reader-panel" role="dialog" aria-label="Bookmarks in this novel">
          <div className="panel-head">
            <p className="panel-title">Bookmarks in this novel</p>
            <span className="muted tiny">{marks.length}</span>
          </div>

          <button type="button" className="btn primary mark-add" onClick={addMark}>
            ＋ Bookmark this spot
          </button>

          {marks.length === 0 ? (
            <p className="muted small panel-empty">
              Save your place here — each bookmark keeps the chapter, the scroll position and an
              optional note.
            </p>
          ) : (
            <ul className="mark-list">
              {marks.map((mark) => (
                <li key={mark.id}>
                  <div className="mark-row">
                    <button
                      type="button"
                      className="mark-jump"
                      onClick={() => jumpToMark(mark)}
                    >
                      <span>{mark.chapterTitle}</span>
                      <span className="mark-sub">
                        {Math.round(mark.fraction * 100)}% into the chapter
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn mark-remove"
                      onClick={() => removeMark(mark.id)}
                      title="Remove bookmark"
                    >
                      ✕
                    </button>
                  </div>
                  <input
                    className="mark-note"
                    value={mark.note}
                    onChange={(event) => updateNote(mark.id, event.target.value)}
                    placeholder="Add a note…"
                    maxLength={160}
                    aria-label={`Note for bookmark in ${mark.chapterTitle}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {panel === 'settings' && (
        <div className="reader-panel settings-panel" role="dialog" aria-label="Reading settings">
          <p className="panel-title">Reading settings</p>
          {!user && (
            <p className="muted small">
              Log in to change and save your reading settings.
            </p>
          )}

          {user && (
            <>
              <div className="setting">
            <span>Theme</span>
            <div className="theme-options">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`theme-swatch theme-${theme.id}${
                    settings.theme === theme.id ? ' is-active' : ''
                  }`}
                  onClick={() => setSettings({ ...settings, theme: theme.id })}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>

          <label className="setting">
            <span>
              Font size <em>{settings.fontSize}px</em>
            </span>
            <input
              type="range"
              min="15"
              max="28"
              step="1"
              value={settings.fontSize}
              onChange={(event) =>
                setSettings({ ...settings, fontSize: Number(event.target.value) })
              }
            />
          </label>

          <label className="setting">
            <span>
              Line height <em>{settings.lineHeight.toFixed(2)}</em>
            </span>
            <input
              type="range"
              min="1.4"
              max="2.4"
              step="0.05"
              value={settings.lineHeight}
              onChange={(event) =>
                setSettings({ ...settings, lineHeight: Number(event.target.value) })
              }
            />
          </label>

          <label className="setting">
            <span>
              Page width <em>{settings.width}px</em>
            </span>
            <input
              type="range"
              min="560"
              max="980"
              step="20"
              value={settings.width}
              onChange={(event) =>
                setSettings({ ...settings, width: Number(event.target.value) })
              }
            />
          </label>
            </>
          )}
        </div>
      )}

      <main className="reader-main">
        <article className="reader-page">
          <p className="chapter-eyebrow">
            {novel.category ? `${novel.category} · ` : ''}Chapter {index + 1} of{' '}
            {chapters.length}
          </p>
          <h1>{chapter.title}</h1>

          {chapter.blocks.map((block, blockIndex) => {
            if (block.type === 'hr') return <hr key={blockIndex} />
            if (block.type === 'quote')
              return (
                <blockquote key={blockIndex}>
                  <RichText text={block.text} />
                </blockquote>
              )
            return (
              <p key={blockIndex}>
                <RichText text={block.text} />
              </p>
            )
          })}

          <nav className="chapter-nav">
            <button
              type="button"
              className="btn ghost"
              disabled={index === 0}
              onClick={() => goToChapter(index - 1)}
            >
              ← Previous
            </button>
            <span className="muted small">
              {chapter.blocks.reduce((sum, block) => sum + (block.text?.split(/\s+/).length || 0), 0)}{' '}
              words
            </span>
            {index < chapters.length - 1 ? (
              <button type="button" className="btn primary" onClick={() => goToChapter(index + 1)}>
                Next chapter →
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={onClose}>
                Finish &amp; return
              </button>
            )}
          </nav>
        </article>
      </main>
    </div>
  )
}
