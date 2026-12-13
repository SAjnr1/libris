import { useEffect, useRef, useState } from 'react'
import { displayName, isAuthor, registerAuthor, signIn, signOut, signUp, usingLocalAuth } from '../lib/auth'
import { goAuth } from '../lib/routes'
import LibrisMark from './LibrisMark'

function BrandLink() {
  return (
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
        <span className="muted tiny">Author studio</span>
      </span>
    </a>
  )
}

function LoginForm({ onUser, onToast, onSwitch }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const emailRef = useRef(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const account = await signIn({ email, password })
      let allowed = await isAuthor(account)
      if (!allowed) {
        const approved = await registerAuthor(account)
        if (approved) allowed = await isAuthor(account)
      }
      if (!allowed) {
        try {
          await signOut()
        } catch {
          // Clear the local session anyway.
        }
        setError('This account is not an author account. Create an author account to publish.')
        return
      }
      onUser(account)
      onToast(`Logged in as ${displayName(account)}.`)
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label className="field">
        Email
        <input
          ref={emailRef}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
      </label>

      <label className="field">
        Password
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          placeholder="Your password"
          required
        />
      </label>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn primary auth-submit" disabled={busy}>
        {busy ? 'Logging in…' : 'Log in as author'}
      </button>

      <p className="auth-switch">
        New to Libris?{' '}
        <button type="button" onClick={() => onSwitch('author-signup')}>
          Create an author account
        </button>
      </p>
    </form>
  )
}

function SignupForm({ onUser, onToast, onSwitch }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const nameRef = useRef(null)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')

    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setBusy(true)
    try {
      const result = await signUp({ name, email, password, author: true })
      if (result.needsConfirmation) {
        setNotice('Check your inbox to confirm the address, then log in as an author.')
        setPassword('')
        setConfirm('')
      } else if (result.user) {
        const approved = await registerAuthor(result.user)
        onUser(result.user)
        onToast(approved ? `Welcome, ${displayName(result.user)}.` : 'Account created. An administrator must approve it before you can publish.')
        if (approved) goAuth('author')
      }
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label className="field">
        Display name
        <input
          ref={nameRef}
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          placeholder="Ada Lovelace"
          maxLength={60}
        />
      </label>

      <label className="field">
        Email
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
      </label>

      <div className="field-row">
        <label className="field">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            placeholder="8 characters or more"
            required
          />
        </label>

        <label className="field">
          Confirm password
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            placeholder="Repeat it"
            required
          />
        </label>
      </div>

      {notice && <p className="auth-notice">{notice}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn primary auth-submit" disabled={busy}>
        {busy ? 'Creating account…' : 'Create author account'}
      </button>

      <p className="auth-switch">
        Already have an account?{' '}
        <button type="button" onClick={() => onSwitch('author-login')}>
          Log in
        </button>
      </p>
    </form>
  )
}

function AccountPanel({ user }) {
  return (
    <>
      <div className="account-card">
        <span className="account-card-avatar" aria-hidden="true">
          {displayName(user).trim().slice(0, 1).toUpperCase() || '☺'}
        </span>
        <div>
          <strong>{displayName(user)}</strong>
          <p className="muted small">{user.email}</p>
        </div>
      </div>

      <p className="auth-sub">
        You are signed in as an author. Your published novels are tied to this account.
      </p>

      <div className="auth-actions">
        <button type="button" className="btn ghost" onClick={() => goAuth('author')}>
          Author dashboard
        </button>
        <button type="button" className="btn ghost" onClick={() => goAuth(null)}>
          Back to the library
        </button>
        <button type="button" className="btn primary" onClick={() => goAuth('author-logout')}>
          Log out
        </button>
      </div>
    </>
  )
}

function LogoutPanel({ user, onUser, onToast }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const logOut = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await signOut()
      onUser(null)
      onToast('You are logged out.')
      goAuth(null)
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <>
      <p className="auth-sub">
        Log out of <strong>{user.email}</strong>? Your novels stay on the shelf — only your session
        on this device ends.
      </p>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="auth-actions">
        <button type="button" className="btn ghost" onClick={() => goAuth('author-account')} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={logOut} disabled={busy}>
          {busy ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </>
  )
}

const COPY = {
  'author-login': {
    eyebrow: 'Author studio',
    title: 'Log in as an author',
    blurb: 'Manage the novels you have published on the shared shelf.',
  },
  'author-signup': {
    eyebrow: 'Author studio',
    title: 'Create an author account',
    blurb: 'Publish your own novels and keep them in one place.',
  },
  'author-account': {
    eyebrow: 'Author account',
    title: 'Signed in',
    blurb: 'Your published novels are tied to this account.',
  },
  'author-logout': {
    eyebrow: 'Signing out',
    title: 'Log out',
    blurb: 'End the author session on this device.',
  },
}

export default function AuthorAuthPage({ route, user, authReady = true, onUser, onToast }) {
  const [authorStatus, setAuthorStatus] = useState(null) // null = checking

  useEffect(() => {
    let cancelled = false
    if (!authReady) {
      return () => {
        cancelled = true
      }
    }
    if (!user) {
      if (route === 'author-account' || route === 'author-logout') goAuth('author-login')
      return () => {
        cancelled = true
      }
    }
    ;(async () => {
      try {
        const allowed = await isAuthor(user)
        if (cancelled) return
        setAuthorStatus(allowed)
        if (!allowed) return
        if (route === 'author-login' || route === 'author-signup') goAuth('author')
      } catch {
        if (!cancelled) setAuthorStatus(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, route, authReady])

  const checking = !authReady || (Boolean(user) && authorStatus === null)
  const notApproved = Boolean(user) && authorStatus === false

  const copy = COPY[route] || COPY['author-login']

  return (
    <div className="auth-page author-auth">
      <header className="auth-top">
        <BrandLink />
        <button type="button" className="auth-back" onClick={() => goAuth(null)}>
          ← Back to the library
        </button>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-title">
          {checking && (
            <>
              <p className="auth-eyebrow">{copy.eyebrow}</p>
              <h1 id="auth-title">{copy.title}</h1>
              <p className="auth-sub">Checking your author access…</p>
            </>
          )}

          {!checking && notApproved && (
            <>
              <p className="auth-eyebrow">Author studio</p>
              <h1 id="auth-title">You are not an approved author</h1>
              <p className="auth-sub">
                This account is not listed in the author allowlist, so it cannot open the author studio.
                Ask an administrator to approve your account.
              </p>
              <div className="auth-actions">
                <button type="button" className="btn ghost" onClick={() => goAuth(null)}>
                  Back to the library
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={async () => {
                    try {
                      await signOut()
                    } catch {
                      // Clear the local session anyway.
                    }
                    onUser(null)
                    goAuth(null)
                  }}
                >
                  Sign out
                </button>
              </div>
            </>
          )}

          {!checking && !notApproved && (
            <>
              <div>
                <p className="auth-eyebrow">{copy.eyebrow}</p>
                <h1 id="auth-title">{copy.title}</h1>
                <p className="auth-sub">{copy.blurb}</p>
              </div>

              {!user && (route === 'author-login' || route === 'author-signup') && (
                <div className="mode-switch" role="tablist" aria-label="Account action">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={route === 'author-login'}
                    className={route === 'author-login' ? 'is-active' : ''}
                    onClick={() => goAuth('author-login')}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={route === 'author-signup'}
                    className={route === 'author-signup' ? 'is-active' : ''}
                    onClick={() => goAuth('author-signup')}
                  >
                    Sign up
                  </button>
                </div>
              )}

              {user && route === 'author-account' && <AccountPanel user={user} />}
              {user && route === 'author-logout' && (
                <LogoutPanel user={user} onUser={onUser} onToast={onToast} />
              )}
              {!user && route === 'author-login' && (
                <LoginForm onUser={onUser} onToast={onToast} onSwitch={goAuth} />
              )}
              {!user && route === 'author-signup' && (
                <SignupForm onUser={onUser} onToast={onToast} onSwitch={goAuth} />
              )}

              {!user && (route === 'author-login' || route === 'author-signup') && (
                <p className="muted tiny auth-note">
                  {usingLocalAuth
                    ? 'No database is connected, so accounts are kept in this browser only. Add Neon keys to use real accounts everywhere.'
                    : 'Accounts are handled by Neon Auth. Your password never reaches the shelf.'}
                </p>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  )
}