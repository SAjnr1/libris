import { useEffect, useRef, useState } from 'react'
import { displayName, signIn, signOut, signUp, usingLocalAuth } from '../lib/auth'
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
        <span className="muted tiny">A shared shelf of novels</span>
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
        {busy ? 'Logging in…' : 'Log in'}
      </button>

      <p className="auth-switch">
        New to Libris?{' '}
        <button type="button" onClick={() => onSwitch('signup')}>
          Create an account
        </button>
      </p>

      <p className="auth-switch">
        Publishing your own work?{' '}
        <button
          type="button"
          onClick={() => goAuth('author-login')}
        >
          Log in as an author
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
      const result = await signUp({ name, email, password })
      if (result.needsConfirmation) {
        setNotice('Check your inbox to confirm the address, then log in.')
        setPassword('')
        setConfirm('')
      } else if (result.user) {
        onUser(result.user)
        onToast(`Welcome, ${displayName(result.user)}.`)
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
        {busy ? 'Creating account…' : 'Create account'}
      </button>

      <p className="auth-switch">
        Already have an account?{' '}
        <button type="button" onClick={() => onSwitch('login')}>
          Log in
        </button>
      </p>

      <p className="auth-switch">
        Publishing your own work?{' '}
        <button
          type="button"
          onClick={() => goAuth('author-signup')}
        >
          Sign up as an author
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
        Bookmarked novels, saved spots and reading progress follow this account, so your place is
        waiting on any device.
      </p>

      <div className="auth-actions">
        <button type="button" className="btn ghost" onClick={() => goAuth('author')}>
          Author dashboard
        </button>
        <button type="button" className="btn ghost" onClick={() => goAuth(null)}>
          Back to the library
        </button>
        <button type="button" className="btn primary" onClick={() => goAuth('logout')}>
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
        <button type="button" className="btn ghost" onClick={() => goAuth('account')} disabled={busy}>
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
  login: {
    eyebrow: 'Welcome back',
    title: 'Log in to Libris',
    blurb: 'Pick up where you left off, with your bookmarks and reading positions intact.',
  },
  signup: {
    eyebrow: 'Join the shelf',
    title: 'Create your account',
    blurb: 'Keep your place in every novel and carry your bookmarks between devices.',
  },
  account: {
    eyebrow: 'Your account',
    title: 'Signed in',
    blurb: 'Everything you save is tied to this reader.',
  },
  logout: {
    eyebrow: 'Signing out',
    title: 'Log out',
    blurb: 'End the session on this device.',
  },
}

export default function AuthPage({ route, user, onUser, onToast }) {
  useEffect(() => {
    if (user && (route === 'login' || route === 'signup')) {
      let authorIntent = false
      try {
        authorIntent = sessionStorage.getItem('libris.authorIntent') === '1'
        if (authorIntent) sessionStorage.removeItem('libris.authorIntent')
      } catch {
        // Private mode — treat as a normal sign-in.
      }
      goAuth(authorIntent ? 'author' : 'account')
    }
    if (!user && (route === 'account' || route === 'logout' || route === 'author')) {
      if (route === 'author') {
        try {
          sessionStorage.setItem('libris.authorIntent', '1')
        } catch {
          // Private mode — the intent simply is not remembered.
        }
      }
      goAuth('login')
    }
  }, [user, route])

  const copy = COPY[route] || COPY.login

  return (
    <div className="auth-page">
      <header className="auth-top">
        <BrandLink />
        <button type="button" className="auth-back" onClick={() => goAuth(null)}>
          ← Back to the library
        </button>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-title">
          <div>
            <p className="auth-eyebrow">{copy.eyebrow}</p>
            <h1 id="auth-title">{copy.title}</h1>
            <p className="auth-sub">{copy.blurb}</p>
          </div>

          {!user && (route === 'login' || route === 'signup') && (
            <div className="mode-switch" role="tablist" aria-label="Account action">
              <button
                type="button"
                role="tab"
                aria-selected={route === 'login'}
                className={route === 'login' ? 'is-active' : ''}
                onClick={() => goAuth('login')}
              >
                Log in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={route === 'signup'}
                className={route === 'signup' ? 'is-active' : ''}
                onClick={() => goAuth('signup')}
              >
                Sign up
              </button>
            </div>
          )}

          {user && route === 'account' && <AccountPanel user={user} />}
          {user && route === 'logout' && (
            <LogoutPanel user={user} onUser={onUser} onToast={onToast} />
          )}
          {!user && route === 'login' && (
            <LoginForm onUser={onUser} onToast={onToast} onSwitch={goAuth} />
          )}
          {!user && route === 'signup' && (
            <SignupForm onUser={onUser} onToast={onToast} onSwitch={goAuth} />
          )}

          {!user && (route === 'login' || route === 'signup') && (
            <p className="muted tiny auth-note">
              {usingLocalAuth
                ? 'No database is connected, so accounts are kept in this browser only. Add Neon keys to use real accounts everywhere.'
                : 'Accounts are handled by Neon Auth. Your password never reaches the shelf.'}
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
