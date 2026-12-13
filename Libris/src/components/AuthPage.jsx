import { useEffect, useRef, useState } from 'react'
import { displayName, isEmailNotVerifiedError, requestPasswordReset, resendVerificationCode, resetPasswordWithCode, signIn, signInWithGoogle, signOut, signUp, usingLocalAuth, verifyEmailCode } from '../lib/auth'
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
  const [view, setView] = useState('login') // 'login' | 'request' | 'reset'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [verifyEmail, setVerifyEmail] = useState('')
  const [verifyCode, setVerifyCode] = useState('')
  const [verifyCooldown, setVerifyCooldown] = useState(0)
  const [verifyResendBusy, setVerifyResendBusy] = useState(false)
  const emailRef = useRef(null)
  const verifyCodeRef = useRef(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [view])

  useEffect(() => {
    if (view === 'verify') verifyCodeRef.current?.focus()
  }, [view])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    if (verifyCooldown <= 0) return
    const timer = setInterval(() => setVerifyCooldown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [verifyCooldown])

  const submitLogin = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const account = await signIn({ email, password })
      onUser(account)
      onToast(`Logged in as ${displayName(account)}.`)
    } catch (problem) {
      if (isEmailNotVerifiedError(problem)) {
        try {
          await resendVerificationCode({ email })
          setVerifyEmail(email)
          setVerifyCode('')
          setView('verify')
          onToast('Verification code sent. Check your inbox.')
        } catch (resendProblem) {
          setError(resendProblem.message)
        }
        return
      }
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const submitVerify = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const user = await verifyEmailCode({ email: verifyEmail, code: verifyCode })
      if (user) {
        onUser(user)
        onToast(`Welcome, ${displayName(user)}.`)
      } else {
        onToast('Email verified. Please log in.')
        setView('login')
        setEmail(verifyEmail)
      }
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const resendVerifyCode = async () => {
    if (verifyResendBusy || verifyCooldown > 0) return
    setVerifyResendBusy(true)
    setError('')
    try {
      await resendVerificationCode({ email: verifyEmail })
      setVerifyCooldown(30)
      onToast('Verification code resent.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setVerifyResendBusy(false)
    }
  }

  const sendResetCode = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset({ email })
      setResetEmail(email)
      setView('reset')
      onToast('Reset code sent. Check your inbox.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const resendResetCode = async () => {
    if (busy || cooldown > 0) return
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset({ email: resetEmail })
      setCooldown(30)
      onToast('Reset code resent.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event) => {
    event.preventDefault()
    if (busy) return
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await resetPasswordWithCode({ email: resetEmail, code, password: newPassword })
      onToast('Password updated. Log in with your new password.')
      setView('login')
      setEmail(resetEmail)
      setPassword('')
      setCode('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  if (view === 'request') {
    return (
      <form className="auth-form" onSubmit={sendResetCode}>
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

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn primary auth-submit" disabled={busy}>
          {busy ? 'Sending…' : 'Send reset code'}
        </button>

        <p className="auth-switch">
          <button type="button" onClick={() => setView('login')}>
            Back to log in
          </button>
        </p>
      </form>
    )
  }

  if (view === 'reset') {
    return (
      <form className="auth-form" onSubmit={submitReset}>
        <p className="auth-sub">Enter the code sent to {resetEmail}.</p>

        <label className="field">
          Code
          <input
            ref={emailRef}
            type="text"
            inputMode="numeric"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="6-digit code"
            required
          />
        </label>

        <label className="field">
          New password
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            placeholder="8 characters or more"
            required
          />
        </label>

        <label className="field">
          Confirm password
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            placeholder="Repeat it"
            required
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn primary auth-submit" disabled={busy}>
          {busy ? 'Resetting…' : 'Reset password'}
        </button>

        <p className="auth-switch">
          <button
            type="button"
            disabled={busy || cooldown > 0}
            onClick={resendResetCode}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </p>

        <p className="auth-switch">
          <button type="button" onClick={() => setView('login')}>
            Back to log in
          </button>
        </p>
      </form>
    )
  }

  if (view === 'verify') {
    return (
      <form className="auth-form" onSubmit={submitVerify}>
        <p className="auth-sub">Enter the code sent to {verifyEmail}.</p>

        <label className="field">
          Code
          <input
            ref={verifyCodeRef}
            type="text"
            inputMode="numeric"
            value={verifyCode}
            onChange={(event) => setVerifyCode(event.target.value)}
            placeholder="6-digit code"
            required
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn primary auth-submit" disabled={busy}>
          {busy ? 'Verifying…' : 'Verify'}
        </button>

        <p className="auth-switch">
          <button
            type="button"
            disabled={verifyResendBusy || verifyCooldown > 0}
            onClick={resendVerifyCode}
          >
            {verifyCooldown > 0 ? `Resend code in ${verifyCooldown}s` : 'Resend code'}
          </button>
        </p>

        <p className="auth-switch">
          <button type="button" onClick={() => { setView('login'); setError('') }}>
            Back to log in
          </button>
        </p>
      </form>
    )
  }

  return (
    <form className="auth-form" onSubmit={submitLogin}>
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

      <p className="auth-switch">
        <button type="button" onClick={() => { setError(''); setView('request') }}>
          Forgot password?
        </button>
      </p>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn primary auth-submit" disabled={busy}>
        {busy ? 'Logging in…' : 'Log in'}
      </button>

      <div className="auth-divider" role="separator" aria-label="or">
        <span>or</span>
      </div>

      <button
        type="button"
        className="btn auth-google"
        disabled={busy}
        onClick={async () => {
          if (busy) return
          setBusy(true)
          setError('')
          try {
            await signInWithGoogle()
          } catch (problem) {
            setError(problem.message)
            setBusy(false)
          }
        }}
      >
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continue with Google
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
  const [step, setStep] = useState('form') // 'form' | 'verify'
  const [pendingEmail, setPendingEmail] = useState('')
  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [resendBusy, setResendBusy] = useState(false)
  const nameRef = useRef(null)
  const codeRef = useRef(null)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  useEffect(() => {
    if (step === 'verify') codeRef.current?.focus()
  }, [step])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setError('')

    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setBusy(true)
    try {
      const result = await signUp({ name, email, password })
      if (result.needsConfirmation) {
        setPendingEmail(email)
        setStep('verify')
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

  const verify = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const user = await verifyEmailCode({ email: pendingEmail, code })
      if (user) {
        onUser(user)
        onToast(`Welcome, ${displayName(user)}.`)
      } else {
        onToast('Email verified. Please log in.')
        onSwitch('login')
      }
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    if (resendBusy || cooldown > 0) return
    setResendBusy(true)
    setError('')
    try {
      await resendVerificationCode({ email: pendingEmail })
      setCooldown(30)
      onToast('Verification code resent.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setResendBusy(false)
    }
  }

  if (step === 'verify') {
    return (
      <form className="auth-form" onSubmit={verify}>
        <p className="auth-sub">Enter the code sent to {pendingEmail}.</p>

        <label className="field">
          Code
          <input
            ref={codeRef}
            type="text"
            inputMode="numeric"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="6-digit code"
            required
          />
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn primary auth-submit" disabled={busy}>
          {busy ? 'Verifying…' : 'Verify'}
        </button>

        <p className="auth-switch">
          <button
            type="button"
            disabled={resendBusy || cooldown > 0}
            onClick={resend}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
        </p>

        <p className="auth-switch">
          <button type="button" onClick={() => { setStep('form'); setError('') }}>
            Back to sign up
          </button>
        </p>
      </form>
    )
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

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn primary auth-submit" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </button>

      <div className="auth-divider" role="separator" aria-label="or">
        <span>or</span>
      </div>

      <button
        type="button"
        className="btn auth-google"
        disabled={busy}
        onClick={async () => {
          if (busy) return
          setBusy(true)
          setError('')
          try {
            await signInWithGoogle()
          } catch (problem) {
            setError(problem.message)
            setBusy(false)
          }
        }}
      >
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        Continue with Google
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

      <div className="auth-actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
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

          {!user && (route === 'login' || route === 'signup') && usingLocalAuth && (
            <p className="muted tiny auth-note">
              No database is connected, so accounts are kept in this browser only. Add Neon keys to use real accounts everywhere.
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
