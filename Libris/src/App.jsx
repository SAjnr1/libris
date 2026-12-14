import { useCallback, useEffect, useRef, useState } from 'react'
import AuthPage from './components/AuthPage'
import AdminAuthPage from './components/AdminAuthPage'
import AdminDashboard from './components/AdminDashboard'
import AuthorAuthPage from './components/AuthorAuthPage'
import AuthorPage from './components/AuthorPage'
import IntroScene from './components/IntroScene'
import Library from './components/Library'
import Reader from './components/Reader'
import SettingsDialog from './components/SettingsDialog'
import UploadDialog from './components/UploadDialog'
import LibrisMark from './components/LibrisMark'
import { currentUser, isAdmin, isAuthor, signOut } from './lib/auth'
import { extractUploadText, MAX_UPLOAD_BYTES, unsupportedMessage, uploadKind } from './lib/extract'
import { authRouteFromHash, goAuth } from './lib/routes'
import {
  DEFAULT_SITE_SETTINGS,
  loadAccount,
  loadBookmarks,
  loadLibrary,
  loadProgressMap,
  loadReaderSettings,
  loadSiteSettings,
  saveSiteSettings,
} from './lib/storage'
import {
  createNovel,
  fetchBookmarkIds,
  fetchLibrary,
  fetchPreferences,
  fetchProgressMap,
  persistProgress,
  savePreferences,
  removeNovel,
  setNovelBookmark,
  updateNovel,
  usingCloud,
} from './lib/store'

const INTRO_KEY = 'libris.intro.v1'

// Play the opening fly-through once per visit; ?intro=1 replays it on demand.
function shouldPlayIntro() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  if (new URLSearchParams(window.location.search).has('intro')) return true
  try {
    return window.sessionStorage.getItem(INTRO_KEY) !== '1'
  } catch {
    return true
  }
}

function titleFromFilename(name) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export default function App() {
  const [library, setLibrary] = useState(() => (usingCloud ? [] : loadLibrary()))
  const [progressMap, setProgressMap] = useState(() => (usingCloud ? {} : loadProgressMap()))
  const [readingId, setReadingId] = useState(null)
  const [upload, setUpload] = useState({ open: false, initial: null, editingId: null })
  const [bookmarks, setBookmarks] = useState(() => (usingCloud ? [] : (loadAccount() ? loadBookmarks() : [])))
  const [site, setSite] = useState(loadSiteSettings)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [user, setUser] = useState(null)
  const [isAuthorAccount, setIsAuthorAccount] = useState(false)
  const [authorChecked, setAuthorChecked] = useState(false)
  const [isAdminAccount, setIsAdminAccount] = useState(false)
  const [adminChecked, setAdminChecked] = useState(false)
  const [authRoute, setAuthRoute] = useState(authRouteFromHash)
  const [authReady, setAuthReady] = useState(false)
  const [loading, setLoading] = useState(usingCloud)
  const [toast, setToast] = useState('')
  const [introOpen, setIntroOpen] = useState(shouldPlayIntro)
  const libraryRef = useRef(library)
  const progressErrorShown = useRef(false)

  useEffect(() => {
    libraryRef.current = library
  }, [library])

  const closeIntro = useCallback(() => {
    try {
      window.sessionStorage.setItem(INTRO_KEY, '1')
    } catch {
      // Private mode without storage — the intro simply plays again next time.
    }
    setIntroOpen(false)
  }, [])

  // #/login, #/signup, #/account and #/logout are the account pages.
  useEffect(() => {
    const sync = () => setAuthRoute(authRouteFromHash())
    window.addEventListener('hashchange', sync)
    window.addEventListener('libris:auth', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('libris:auth', sync)
    }
  }, [])

  // Restore a saved session, then follow sign-ins and sign-outs.
  // The OAuth redirect lands back here with a `neon_auth_session_verifier`
  // query param; `currentUser()` (-> `neon.auth.getSession()`) exchanges it
  // for a session. Retry a few times because the exchange can race with React
  // StrictMode's double mount in development or with a slow first consent.
  useEffect(() => {
    let cancelled = false
    const hadVerifier = new URLSearchParams(window.location.search).has(
      'neon_auth_session_verifier',
    )
    const run = async () => {
      let account = null
      const attempts = hadVerifier ? 5 : 1
      for (let i = 0; i < attempts && !cancelled; i++) {
        try {
          account = await currentUser()
        } catch {
          account = null
        }
        if (account || !hadVerifier) break
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      if (cancelled) return
      setUser(account)
      setAuthReady(true)
      if (hadVerifier && !account) {
        setToast('Google sign-in did not complete — please try again.')
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [])

  // Load saved appearance/reader preferences from Neon for signed-in users.
  useEffect(() => {
    if (!usingCloud || !authReady || !user) return undefined
    let cancelled = false
    fetchPreferences()
      .then(({ siteSettings, readerSettings }) => {
        if (cancelled) return
        if (siteSettings) setSite(siteSettings)
        if (readerSettings) saveReaderSettings(readerSettings)
      })
      .catch(() => {
        if (cancelled) return
        setToast('Could not load your settings — using saved defaults.')
      })
    return () => {
      cancelled = true
    }
  }, [authReady, user])

  // Reload bookmarks when the account changes in local mode.
  useEffect(() => {
    if (usingCloud) return
    const timer = setTimeout(() => {
      setBookmarks(loadAccount() ? loadBookmarks() : [])
    }, 0)
    return () => clearTimeout(timer)
  }, [user])

  // Track whether the signed-in account is an author account.
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      if (!user) {
        if (!cancelled) {
          setIsAuthorAccount(false)
          setAuthorChecked(true)
        }
        return
      }
      try {
        const value = await isAuthor(user)
        if (!cancelled) {
          setIsAuthorAccount(value)
          setAuthorChecked(true)
        }
      } catch {
        if (!cancelled) {
          setIsAuthorAccount(false)
          setAuthorChecked(true)
        }
      }
    }
        run()
    return () => {
      cancelled = true
    }
  }, [user])

  // Track whether the signed-in account is an admin account.
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      if (!user) {
        if (!cancelled) {
          setIsAdminAccount(false)
          setAdminChecked(true)
        }
        return
      }
      try {
        const value = await isAdmin(user)
        if (!cancelled) {
          setIsAdminAccount(value)
          setAdminChecked(true)
        }
      } catch {
        if (!cancelled) {
          setIsAdminAccount(false)
          setAdminChecked(true)
        }
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [user])


  const identity = user?.id || 'guest'

  // Load the shared shelf from Neon once; fall back to this browser's copy.
  // Re-runs when the account changes, because bookmarks and progress are per reader.
  useEffect(() => {
    if (!usingCloud || !authReady) return undefined
    let cancelled = false

    Promise.all([fetchLibrary(), fetchBookmarkIds(), fetchProgressMap()])
      .then(([novels, ids, progress]) => {
        if (cancelled) return
        setLibrary((current) => {
          const known = new Set(novels.map((novel) => novel.id))
          return [...current.filter((novel) => !known.has(novel.id)), ...novels]
        })
        setBookmarks(ids)
        setProgressMap(progress)
      })
      .catch(() => {
        if (cancelled) return
        setLibrary(loadLibrary())
        setBookmarks(loadBookmarks())
        setProgressMap(loadProgressMap())
        setToast('Could not reach the library database — showing books saved in this browser.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [authReady, identity])

  // Send visitors without an author account away from the author studio.
  useEffect(() => {
    if (!authReady || !authorChecked) return
    // Allow anonymous visitors to reach the author log-in and sign-up pages;
    // only the dashboard, account and log-out pages require an author session.
    const needsAuthorSession =
      authRoute === 'author' || authRoute === 'author-account' || authRoute === 'author-logout'
    if (!needsAuthorSession) return
    if (!user || !isAuthorAccount) goAuth('author-login')
  }, [authReady, authorChecked, authRoute, user, isAuthorAccount])

  // Send visitors without an admin account away from the admin area.
  useEffect(() => {
    if (!authReady || !adminChecked) return
    const needsAdminSession =
      authRoute === 'admin' ||
      authRoute === 'admin-logout' ||
      authRoute === 'admin-dashboard'
    if (!needsAdminSession) return
    if (!user || !isAdminAccount) goAuth('admin-login')
  }, [authReady, adminChecked, authRoute, user, isAdminAccount])

  const handleSiteChange = useCallback((next) => {
    setSite(next)
    if (usingCloud && user) {
      savePreferences(next, loadReaderSettings()).catch(() => {
        setToast('Could not save settings — try again.')
      })
    }
  }, [user])

  // Apply the site appearance choice to the document root.
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const apply = () => {
      root.dataset.theme =
        site.theme === 'system' ? (media.matches ? 'dark' : 'light') : site.theme
      root.dataset.accent = site.accent
      root.dataset.font = site.font
      root.dataset.size = site.size
      root.dataset.density = site.density
    }

    apply()
    if (user) saveSiteSettings(site)

    if (site.theme !== 'system') return undefined
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [site, user])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 4200)
    return () => clearTimeout(timer)
  }, [toast])

  const publish = useCallback(async (draft) => {
    try {
      const novel = await createNovel({
        title: draft.title,
        author: draft.author,
        description: draft.description,
        text: draft.text,
        category: draft.category || 'Uncategorised',
        chapterCount: draft.chapterCount,
        wordCount: draft.wordCount,
        coverUrl: draft.coverUrl,
        coverPublicId: draft.coverPublicId,
      })
      setLibrary((current) => [novel, ...current])
      setUpload({ open: false, initial: null })
      setReadingId(novel.id)
      setToast(`“${novel.title}” is now on the shelf.`)
      return null
    } catch (error) {
      return error?.code === 'local-full'
        ? 'Could not save the book — this browser’s storage is full. Try a shorter file.'
        : 'Could not save the book — check the database connection and try again.'
    }
  }, [])

  const handleFiles = useCallback(async (files) => {
    if (usingCloud && !isAuthorAccount) {
      try {
        sessionStorage.setItem('libris.authorIntent', '1')
      } catch {
        // Private mode — the intent simply is not remembered.
      }
      setToast('Log in as an author to publish a book.')
      goAuth('author-login')
      return
    }
    const file = files[0]
    if (!file) return

    const kind = uploadKind(file.name)
    if (kind === 'unsupported' || kind === 'legacy-doc') {
      setToast(unsupportedMessage(file.name))
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setToast('That file is too large — keep it under 50 MB.')
      return
    }

    setToast('Reading the file…')
    try {
      const { text } = await extractUploadText(file)
      setUpload({
        open: true,
        initial: { text, fileName: file.name, title: titleFromFilename(file.name) },
      })
    } catch (error) {
      setToast(error.message)
    }
  }, [isAuthorAccount])

  const handleUpdate = useCallback(async (id, draft) => {
    try {
      const updated = await updateNovel(id, draft)
      setLibrary((current) => current.map((item) => (item.id === id ? updated : item)))
      setUpload({ open: false, initial: null, editingId: null })
      setToast(`“${updated.title}” was updated.`)
      return null
    } catch {
      return 'Could not update the book — check the database connection and try again.'
    }
  }, [])

  const handleEdit = useCallback((novel) => {
    setUpload({
      open: true,
      initial: {
        title: novel.title,
        author: novel.author,
        description: novel.description,
        category: novel.category,
        text: novel.text,
        coverUrl: novel.coverUrl,
        coverPublicId: novel.coverPublicId,
        fileName: '',
      },
      editingId: novel.id,
    })
  }, [])

  const handleDelete = useCallback(async (novel) => {
    if (usingCloud && (!user || novel.ownerId !== user.id)) {
      setToast('Only the author can remove this book.')
      return
    }
    if (!window.confirm(`Remove “${novel.title}” from the library?`)) return

    try {
      await removeNovel(novel.id)
    } catch {
      setToast('Could not remove the book — try again.')
      return
    }

    setLibrary((current) => current.filter((item) => item.id !== novel.id))
    setBookmarks((current) => current.filter((id) => id !== novel.id))
    setProgressMap((current) => {
      const copy = { ...current }
      delete copy[novel.id]
      return copy
    })
    setToast(`“${novel.title}” was removed.`)
  }, [user])

  const handleProgress = useCallback(
    (progress) => {
      if (!readingId) return
      setProgressMap((prev) => ({ ...prev, [readingId]: progress }))
      persistProgress(readingId, progress).catch(() => {
        if (progressErrorShown.current) return
        progressErrorShown.current = true
        setToast('Your reading position could not be saved.')
      })
    },
    [readingId],
  )

  const toggleBookmark = useCallback(
    async (id) => {
      if (!user) {
        setToast('Log in to bookmark books.')
        goAuth('login')
        return
      }
      const exists = bookmarks.includes(id)
      const next = exists ? bookmarks.filter((item) => item !== id) : [id, ...bookmarks]
      const novel = libraryRef.current.find((item) => item.id === id)

      setBookmarks(next)
      if (novel) {
        setToast(exists ? `“${novel.title}” removed from bookmarks.` : `“${novel.title}” bookmarked.`)
      }

      try {
        await setNovelBookmark(id, !exists)
      } catch {
        // Undo only this star, keeping any other changes made while it was in flight.
        setBookmarks((current) =>
          exists ? [id, ...current.filter((item) => item !== id)] : current.filter((item) => item !== id),
        )
        setToast('Could not update bookmarks — try again.')
      }
    },
    [bookmarks, user],
  )

  const readingNovel = readingId ? library.find((novel) => novel.id === readingId) : null

  if (loading) {
    return (
      <>
        {introOpen && <IntroScene onDone={closeIntro} />}
        <div className="library">
          <main className="library-main">
            <section className="empty-state">
              <div className="empty-illustration" aria-hidden="true">
                <LibrisMark />
              </div>
              <h1>Opening the shelf…</h1>
              <p className="muted">Fetching books from the shared library.</p>
            </section>
          </main>
        </div>
      </>
    )
  }

  return (
    <>
      {introOpen && <IntroScene onDone={closeIntro} />}

      {authRoute === 'admin' || authRoute === 'admin-login' || authRoute === 'admin-logout' || authRoute === 'admin-dashboard' ? (
        authRoute === 'admin-dashboard' ? (
          !authReady || !adminChecked ? (
            <div className="library">
              <main className="library-main">
                <section className="empty-state">
                  <div className="empty-illustration" aria-hidden="true">
                    ▤
                  </div>
                  <h1>Checking administrator access…</h1>
                  <p className="muted">One moment.</p>
                </section>
              </main>
            </div>
          ) : !user || !isAdminAccount ? null : (
            <AdminDashboard onToast={setToast} />
          )
        ) : (
          <AdminAuthPage key={user?.id || 'anon'} route={authRoute} user={user} authReady={authReady} onUser={setUser} onToast={setToast} />
        )
      ) : authRoute?.startsWith('author-') ? (
        <AuthorAuthPage key={user?.id || 'anon'} route={authRoute} user={user} authReady={authReady} onUser={setUser} onToast={setToast} />
      ) : authRoute === 'author' ? (
        !authReady || !authorChecked ? (
          <div className="library">
            <main className="library-main">
              <section className="empty-state">
                <div className="empty-illustration" aria-hidden="true">
                  ▤
                </div>
                <h1>Checking author access…</h1>
                <p className="muted">One moment.</p>
              </section>
            </main>
          </div>
        ) : !user || !isAuthorAccount ? null : (
          <AuthorPage
          user={user}
          novels={library}
          cloud={usingCloud}
          onAdd={() => setUpload({ open: true, initial: null, editingId: null })}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onBack={() => goAuth(null)}
          onOpenSettings={() => {
            if (!user) {
              setToast('Log in to change appearance settings.')
              goAuth('login')
              return
            }
            setSettingsOpen(true)
          }}
          onSignOut={async () => {
            try {
              await signOut()
            } catch {
              // Clear the local session anyway.
            }
            setUser(null)
            setToast('You are logged out.')
            goAuth(null)
          }}
        />
        )
      ) : authRoute ? (
        <AuthPage route={authRoute} user={user} onUser={setUser} onToast={setToast} />
      ) : readingNovel ? (
        <Reader
          key={readingNovel.id}
          user={user}
          novel={readingNovel}
          progress={progressMap[readingNovel.id]}
          onProgress={handleProgress}
          onClose={() => setReadingId(null)}
          bookmarked={bookmarks.includes(readingNovel.id)}
          onToggleBookmark={() => toggleBookmark(readingNovel.id)}
          onToast={setToast}
        />
      ) : (
        <Library
          novels={library}
          progressMap={progressMap}
          bookmarks={bookmarks}
          user={user}
          onToggleBookmark={toggleBookmark}
          onOpen={setReadingId}
          onToast={setToast}
          onUploadClick={() => {
            if (usingCloud && !isAuthorAccount) {
              try {
                sessionStorage.setItem('libris.authorIntent', '1')
              } catch {
                // Private mode — the intent simply is not remembered.
              }
              setToast('Log in as an author to publish a book.')
              goAuth('author-login')
              return
            }
            setUpload({ open: true, initial: null })
          }}
          onFiles={handleFiles}
          onOpenSettings={() => {
            if (!user) {
              setToast('Log in to change appearance settings.')
              goAuth('login')
              return
            }
            setSettingsOpen(true)
          }}
          onOpenAuth={() => goAuth(user ? 'account' : 'login')}
        />
      )}

      {upload.open && (
        <UploadDialog
          initial={upload.initial}
          onClose={() => setUpload({ open: false, initial: null, editingId: null })}
          onSubmit={upload.editingId ? (draft) => handleUpdate(upload.editingId, draft) : publish}
          heading={upload.editingId ? 'Edit book' : 'Publish a book'}
          submitLabel={upload.editingId ? 'Save changes' : 'Publish to library'}
        />
      )}

      {settingsOpen && (
        <SettingsDialog
          settings={site}
          onChange={handleSiteChange}
          onReset={() => handleSiteChange(DEFAULT_SITE_SETTINGS)}
          onClose={() => setSettingsOpen(false)}
          user={user}
          onToast={setToast}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      <footer className="site-footer" role="contentinfo">
        {!authRoute && !readingId && (!user || (!isAuthorAccount && !isAdminAccount)) ? (
          <button type="button" className="copyright-trigger" onClick={() => goAuth('admin-login')}>
            ©
          </button>
        ) : (
          <span>©</span>
        )}{' '}
        2026 Libris. All rights reserved.
      </footer>
    </>
  )
}
